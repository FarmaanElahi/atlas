# Use Chrome CDP for visual testing

Agents cannot look at the browser directly. Typecheck and build only prove that
the code compiles. Every feature must be exercised in a real Chrome instance and
checked visually through the Chrome DevTools Protocol (CDP).

## 1. Build the extension

```bash
pnpm install
pnpm build        # production → bundle/ (Atlas)
pnpm build:dev    # development → dist/ (Atlas Dev)
pnpm dev          # dev watch → dist/ (Atlas Dev)
```

For visual iteration, use `pnpm dev` and reload the **Atlas Dev** extension in
Chrome after each rebuild. `bundle/` and `dist/` are separate paths, so both
extensions can be loaded side by side.

## 2. Launch Chrome with remote debugging

Use a **dedicated profile inside the project**, never the user's normal Chrome
profile. It is hidden, local, and ignored by git.

```bash
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PROFILE="$PWD/.chrome-profile"
EXTENSION="$PWD/dist"

# Headed (visible browser)
"$CHROME" \
  --remote-debugging-port=9222 \
  --user-data-dir="$PROFILE" \
  --disable-extensions-except="$EXTENSION" \
  --load-extension="$EXTENSION" \
  --no-first-run \
  --no-default-browser-check

# Headless
"$CHROME" \
  --headless=new \
  --remote-debugging-port=9222 \
  --user-data-dir="$PROFILE" \
  --disable-extensions-except="$EXTENSION" \
  --load-extension="$EXTENSION" \
  --no-first-run \
  --no-default-browser-check
```

Use headed mode for normal visual checks. Headless mode is useful for automated
screenshots and CI; extension support depends on the Chrome version.

Notes:

- On Linux, use `google-chrome` or `chromium` instead of the macOS path.
- Some Chrome builds disable `--load-extension`. If that flag is unavailable,
  use Chrome for Testing/Chromium, or load `dist/` once manually from
  `chrome://extensions` and reuse the same profile.
- Keep this Chrome window open while testing.
- The profile stores the broker login. Do not commit it or delete it without
  asking.
- The user must log in to the broker manually. Never automate credentials, OTPs,
  or trading actions. If the page is logged out, stop and ask the user to log in
  in the CDP Chrome window.

Confirm that CDP is reachable:

```bash
curl http://127.0.0.1:9222/json/version
curl http://127.0.0.1:9222/json/list
```

## 3. Take a visual check

A visual check means:

1. Navigate to the target broker page.
2. Wait for the chart to finish rendering.
3. Perform the feature's action.
4. Capture a screenshot.
5. Inspect the console for errors.
6. Confirm the chart and the broker's own indicators still work.

Minimal CDP screenshot script (Node 22+ has a global `WebSocket`):

```js
import { writeFileSync } from "node:fs";

const targets = await fetch("http://127.0.0.1:9222/json/list").then((r) => r.json());
const page = targets.find(
  (target) => target.type === "page" && target.url.includes("tv.dhan.co"),
);

if (!page) throw new Error("Open tv.dhan.co in the CDP Chrome window first");

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});

let nextId = 0;
const pending = new Map();

ws.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const { resolve, reject } = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) reject(new Error(JSON.stringify(message.error)));
  else resolve(message.result);
});

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

await send("Page.enable");
await send("Runtime.enable");

const shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync("/tmp/atlas-check.png", Buffer.from(shot.data, "base64"));

console.log("saved /tmp/atlas-check.png");
ws.close();
```

Capture screenshots before and after the feature change when that makes the
result easier to judge. Save them under a temp directory and do not commit them.

## 4. Reload the extension after a build

Chrome does not pick up a rebuilt extension automatically. Either restart the
CDP Chrome instance, or open `chrome://extensions` in that instance and reload
the extension. The internal
`chrome.developerPrivate.reload(extensionId, { failQuietly: true })` API works
from the extensions page.

After reloading the extension, reload the broker tab before checking the page.
Content scripts do not update in already-open tabs.

## 5. Inspect console errors

Enable `Runtime` and `Log` before reloading the page. Failures inside a MAIN-world
content script appear in the page console and are easy to miss. Check for:

- uncaught exceptions;
- CSP violations;
- failed content-script injection;
- chart or indicator errors.

A feature is not verified just because it appears in a screenshot. Check that it
does not break the rest of the chart.

## Checklist

- [ ] Extension loaded from the latest `dist/` (or `bundle/` for production).
- [ ] Broker page reloaded after the extension reload.
- [ ] Feature action performed manually through the UI.
- [ ] Screenshot captured and visually inspected.
- [ ] Console checked for errors.
- [ ] Broker chart and existing indicators still work.
- [ ] Result reported with the screenshot path and any limitations.
