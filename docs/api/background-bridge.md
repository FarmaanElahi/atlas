# Background bridge

Status: **internal v1**

Code:

- `src/core/lib/bridge/page-bridge.ts` — MAIN-world page transport
- `src/content/bridge/page-bridge.ts` — isolated-world page handler
- `src/core/lib/background/protocol.ts` — content → service-worker messages
- `src/content/background/runtime-client.ts` — content → service-worker client
- `src/background/utils/router.ts` — service-worker action router
- `src/background/index.ts` — worker entry that installs the router

Related: [Atlas architecture](../architecture.md), [Storage API](storage.md),
[Earnings API](earnings.md), [ChartInk API](chartink.md),
[Platform Symbols API](platform-symbols.md).

## Purpose

The Background bridge is the shared transport for Atlas features that need to
cross from the MAIN world to the isolated content script, and sometimes from the
content script to the extension service worker.

It exists so every feature does not invent its own request ids, timeouts,
response envelopes, and error handling. Storage and Earnings use it; later
features can add a channel without copying the transport.

It is internal infrastructure. There is no `window.atlasBackground` global.

## The two layers

```text
MAIN world
  window.atlas<Feature>
    └─ PageBridgeClient
         │  window.postMessage: atlas:<feature>:request
         ▼
Isolated content script
  installPageBridgeHandler
    ├─ storage: chrome.storage.local
    └─ background: requestBackground
         │  chrome.runtime.sendMessage: atlas:background:request
         ▼
Extension service worker
  installBackgroundRouter
    └─ feature action handler
         │  NSE HTTP, chrome.storage.local, alarms, etc.
         ▼
      response
    ▲
  PageBridgeClient promise resolves
```

The page layer and the runtime layer are separate because they solve different
problems:

- The MAIN world has no extension APIs. It can only use `window.postMessage`.
- The content script is isolated and can use `chrome.runtime` and
  `chrome.storage`.
- Cross-origin HTTP is unreliable from the page or content script because of
  page CORS. The extension service worker owns those requests with minimal host
  permissions.

Storage uses only the page layer. Earnings uses both layers.

## Page bridge

### MAIN-world client

```ts
new PageBridgeClient({
  requestType: "atlas:<feature>:request",
  responseType: "atlas:<feature>:response",
  idPrefix: "atlas-<feature>",
  timeoutMs: 60_000, // optional; zero or omitted means no timeout
});
```

| Method                          | Behavior                                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `request<T>(payload, options?)` | Posts one request and resolves its `value`. Rejects on timeout, bridge error, or postMessage failure.     |
| `subscribe<T>(type, listener)`  | Listens for feature-owned change events. Returns an unsubscribe function.                                 |
| `dispose()`                     | Removes the page listener, clears subscribers, and rejects pending requests. Used for teardown and tests. |

The client:

- Adds a unique id to every request.
- Keeps one `message` listener for the page lifetime.
- Matches responses by `id`, not by request order.
- Ignores messages whose `event.source` is not this window.
- Clears the matching timeout when a response arrives.
- Dispatches feature change events before response handling.
- Does not retry. Retry policy belongs to the feature handler.

### Wire shapes

Request:

```ts
{
  ...payload,
  type: "atlas:<feature>:request",
  id: "atlas-<feature>-42"
}
```

Response:

```ts
{
  type: "atlas:<feature>:response",
  id: "atlas-<feature>-42",
  ok: true,
  value: unknown
}
```

or:

```ts
{
  type: "atlas:<feature>:response",
  id: "atlas-<feature>-42",
  ok: false,
  error: "Human-readable failure"
}
```

Change event:

```ts
{
  ...payload,
  type: "atlas:<feature>:changed"
}
```

- Payloads must be structured-cloneable.
- `type` and `id` are written after the payload, so a payload cannot override
  them.
- Errors are strings across the boundary. Callers wrap them in `Error` when
  rejecting a promise.
- The envelope has no version field. Versioning belongs to the feature's API
  and storage keys, for example `atlas.earnings.v1.cache`.

### Content-script handler

```ts
installPageBridgeHandler({
  requestType: "atlas:<feature>:request",
  responseType: "atlas:<feature>:response",
  async handle(request) {
    // The feature validates its own fields and returns the value.
    return value;
  },
});
```

The handler:

- Ignores messages from other windows and other channel types.
- Owns the response envelope and error conversion.
- Calls the feature handler asynchronously, so a synchronous throw becomes an
  error response.
- Returns a cleanup function for tests or feature teardown. Normal content
  entry points keep the handler installed for the page lifetime.
- Does not validate feature-specific fields. That stays in the feature handler.

Use `postPageEvent(type, payload)` to send a feature-owned change event to the
MAIN world. Storage uses this for `chrome.storage.local` changes; Earnings uses it
for cache writes from the service worker.

## Runtime bridge

The runtime layer is only for content-script → service-worker calls. The MAIN
world never talks to `chrome.runtime` directly.

### Protocol

```ts
interface BackgroundRequest {
  type: "atlas:background:request";
  action: string; // e.g. "earnings/request"
  payload?: unknown;
}

type BackgroundResponse =
  | { type: "atlas:background:response"; ok: true; value: unknown }
  | { type: "atlas:background:response"; ok: false; error: string };
```

### Content client

```ts
const value = await requestBackground<T>("earnings/request", { force: true }, 60_000);
```

`requestBackground`:

- Wraps `chrome.runtime.sendMessage` in a promise.
- Applies a one-shot timeout so a terminated or missing worker cannot hang the
  page bridge forever.
- Surfaces `chrome.runtime.lastError` as a rejected promise.
- Rejects malformed responses and error responses.

### Worker router

```ts
registerBackgroundHandler("earnings/request", async (payload) => {
  return readEarningsCalendar({ force: isForce(payload) });
});

installBackgroundRouter();
```

The router:

- Installs one `chrome.runtime.onMessage` listener.
- Ignores messages that are not `atlas:background:request`.
- Looks up the action in a handler map.
- Sends `{ ok: true, value }` or `{ ok: false, error }`.
- Returns `true` to keep the async response channel open.
- Returns an unknown-action error instead of silently dropping the request.
- Does not retry or cache. Those are feature responsibilities.

The worker entry is `src/background/index.ts`. It installs the router and the
feature handlers before messages arrive. A service worker can be terminated
between requests; a new request wakes it, and the alarm wakes it for scheduled
work.

## Storage example

Storage is the minimal page-bridge-only consumer:

```text
window.atlasStorage
  → PageBridgeClient (atlas:storage:request)
  → content script
  → chrome.storage.local
  → atlas:storage:response
```

- `StorageApi` uses `PageBridgeClient` with `atlas:storage:*`.
- `installStorageBridge` uses `installPageBridgeHandler` and calls
  `chrome.storage.local` directly.
- `atlas:storage:changed` carries `chrome.storage.onChanged` changes.
- It does not use the service worker.

## Earnings example

Earnings uses both layers and a cache relay:

```text
window.atlasEarnings
  → PageBridgeClient (atlas:earnings:request)
  → content script
  → requestBackground("earnings/request")
  → service worker: cache read / NSE fetch / normalize
  → chrome.storage.local
  → content script storage relay
  → postPageEvent("atlas:earnings:changed")
  → EarningsApi subscribers
```

The worker registers `earnings/request` with `registerBackgroundHandler`.
`EarningsService` owns the cache, NSE requests, and the 30-minute alarm. The page
bridge timeout is 60 seconds; the worker uses 20-second NSE requests and a
10-second warm-up retry.

## ChartInk example

ChartInk uses both layers without cache or storage:

```text
window.atlasChartInk
  → PageBridgeClient (atlas:chartink:request)
  → content script
  → requestBackground("chartink/run")
  → service worker: GET scan page → POST ChartInk process
  → normalized snapshot
  → ChartInk page
```

The worker registers `chartink/run` with `registerBackgroundHandler`.
`ChartInkService` is stateless: no cache, no alarm, and no result storage. Saved
scans and shortcut groups belong to `ChartInkApi`, which persists only
configuration through the storage API.

## Adding a consumer

1. **Define the channel.** Add request/response/change constants and payload
   types under `src/core/lib/<feature>/protocol.ts`.
2. **Create the MAIN API.** Use `PageBridgeClient`. Install the API from
   `src/main/index.ts` at page level, or inside `onChartWidget` when it needs the
   host datafeed. Add its global to `types/global.d.ts`.
3. **Install the content handler.** Use `installPageBridgeHandler` from
   `src/content/index.ts`. If the feature needs extension APIs or cross-origin
   HTTP, call `requestBackground`.
4. **Register the worker action.** Use `registerBackgroundHandler` from a feature
   installer called by `src/background/index.ts`.
5. **Push updates when needed.** Have the content script listen to
   `chrome.storage.onChanged` or another extension event and call
   `postPageEvent`. Do not poll.
6. **Test both worlds.** Drive the real client and handler in jsdom, and test the
   worker service with mocked `chrome.*` and `fetch`.
7. **Document it.** Add `docs/api/<feature>.md`, a row in the architecture API
   map, and the glossary terms that the feature introduces.

## Limits and non-goals

- No public background API and no general event bus.
- No cross-origin frame support. The page bridge is same-window only.
- No binary payloads, streams, or large transfers. Keep messages small.
- No request cancellation or abort. A timeout rejects the caller; the worker may
  still finish and write its cache.
- No automatic retry. Features decide whether a failed request is retryable.
- No ordering guarantee across concurrent requests. Responses are correlated by
  id.
- Channel names are not a security boundary. The content script validates the
  request shape; the worker only exposes registered actions.
- Long-lived work belongs in the service worker and its cache, not in a page
  message.
