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

Use **Chrome for Testing**, not regular Google Chrome. Regular Chrome 156
ignores `--load-extension`, so the extension never loads.

Do not use `--no-sandbox`. Do not launch the broker page in headless mode. Use a
headed window so the user can complete the broker login manually.

```bash
# Chrome for Testing installed by Playwright on this machine.
CHROME="$HOME/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
PROFILE="$PWD/.chrome-profile-cft"
EXTENSION="$PWD/dist"

# Headed (visible browser) — use this for visual testing and login.
"$CHROME" \
  --use-mock-keychain \
  --password-store=basic \
  --remote-debugging-port=9222 \
  --user-data-dir="$PROFILE" \
  --disable-extensions-except="$EXTENSION" \
  --load-extension="$EXTENSION" \
  --no-first-run \
  --no-default-browser-check
```

Notes:

- On Linux, use `google-chrome` or `chromium` instead of the macOS path.
- Use Chrome for Testing. Regular Chrome 156 ignores `--load-extension`; the
  extension is never loaded by the command above.
- If the Playwright cache path differs, locate it with
  `find "$HOME/Library/Caches/ms-playwright" -name "Google Chrome for Testing" -print`.
- Keep this Chrome window open only while actively testing.
- Use a **Chrome for Testing profile**, not a profile created by regular Chrome.
  Mixing profiles can make macOS prompt for the “Chromium Safe Storage” keychain
  password while Chrome for Testing tries to decrypt the copied cookies. If that
  happens, close Chrome and use a fresh `.chrome-profile-cft` profile, then log
  in again.
- `.chrome-profile-cft` is disposable. It is not committed and must be deleted
  when the testing session ends. Never point the CDP browser at the user's
  normal Chrome profile.
- `--use-mock-keychain --password-store=basic` keeps a disposable test profile
  from prompting for the macOS login keychain. They are for testing only; do not
  use them for regular browsing. Never ask for or handle the user's keychain
  password.
- The user must log in to the broker manually. Never automate credentials, OTPs,
  or trading actions. If the page is logged out, stop and ask the user to log in
  in the CDP Chrome window.
- Never add `--no-sandbox` to these commands.
- Headless mode is not used for broker testing. It cannot present the login
  screen and can have different extension behavior.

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
const page = targets.find((target) => target.type === "page" && target.url.includes("tv.dhan.co"));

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

## 6. Stop Chrome and delete the test profile

When testing is complete — and always once the related pull request or change is
merged — close the CDP Chrome instance and delete the disposable profile. Do not
leave a Chrome window or a test profile behind.

1. Close the browser gracefully through CDP (`Browser.close`) or quit the
   application normally.
2. Confirm CDP is gone:

   ```bash
   curl --max-time 1 http://127.0.0.1:9222/json/version
   ```

   This should fail. Also confirm no Chrome for Testing process is still running
   with the test `--user-data-dir`.

3. Delete the disposable profile:

   ```bash
   rm -rf "$PWD/.chrome-profile-cft"
   ```

4. Delete temporary screenshots, logs, extension copies, and test data created
   for the run. Never delete the user's normal Chrome profile or unrelated
   browser data.

If more testing is required immediately, keep the browser open only until that
specific follow-up is finished, then repeat the cleanup. If testing is needed
later, launch a fresh profile instead of reusing an abandoned one.

## Checklist

- [ ] Chrome for Testing launched in headed mode, without `--no-sandbox`.
- [ ] Extension loaded from the latest `dist/` (or `bundle/` for production).
- [ ] Broker page reloaded after the extension reload.
- [ ] User completed the broker login manually.
- [ ] Feature action performed manually through the UI.
- [ ] Screenshot captured and visually inspected.
- [ ] Console checked for errors.
- [ ] Broker chart and existing indicators still work.
- [ ] Result reported with the screenshot path and any limitations.
- [ ] CDP Chrome closed and disposable test profile deleted after testing/merge.
