# Feedbag Manual Run-Through

This checklist verifies the parts of Feedbag that automated tests cannot reach: the Chrome extension in a real browser,
and the full path from a click on a page to Claude Code resolving the feedback. It is the verification for work units
U4 and U5 in the [implementation plan](feature-implementation-plan.md). It has one line for every row of the spec's
[Edge Cases and Failure Modes](feature-specification.md#edge-cases-and-failure-modes) table.

Run it after the [U0 Chrome connection spike](../../../spike/README.md) passes, on current stable Chrome. Record the
Chrome version and the date at the top of your copy.

## Results of the automated run

Run on 2026-11-27 in Chrome for Testing 158.0.8127.88 (the current stable version) on macOS arm64, both headless and in
a visible window on a Retina display, with [`spike/browser-run/run.mjs`](../../../spike/browser-run/run.mjs) and
[`with-claude.mjs`](../../../spike/browser-run/with-claude.mjs). It drives the real extension with real mouse and
keyboard input, the real `feedbag start`, and the real `feedbag mcp`. Branded Chrome refuses to load an unpacked
extension from the command line, so Chrome for Testing is the closest automated equivalent.

- **Success criterion:** passed. A comment made in Chrome on the **Place order** button reached Claude Code
  (`claude -p`), which changed `.btn-primary` from `font-size: 14px` to `18px` in the project's source without asking
  which button was meant, and resolved the batch with a note.
- **Edge-case rows run in the browser and passed, in both modes:**
  - double-clicking Send saves one batch, and double-clicking an element opens one form
  - not paired after `new-code`; nothing listening
  - picking a link or button causes no navigation and no alert; a synthetic click makes no pick
  - an invisible layer (↓ reaches the `span`); a hover-only menu item; an element taller than the window
    (`extends_past_window: true`); an embedded frame (`embedded_frame: true`)
  - a reload with the form open keeps the text; an empty comment is refused; a Chrome internal page is refused
  - page pixel density 0.5, 1, 1.75, and 2 (the 50% and 175% zoom rows), with captures at both 1x (headless) and 2x
    (Retina): the outline lands on the element every time, checked by pixel color
  - a query string, a fragment, and hidden and password values are all removed
- **Bugs this run found, all fixed:**
  - the outline drawn at twice its position when Chrome captured at a different scale than the page's pixel density
  - a double-clicked Send saving twice, and a double-clicked element opening two forms
  - the popup not showing "Not paired" or "No Feedbag service running", and a stray "null" in it
  - embedded frames impossible to pick
  - a pick hanging forever in a window the system treats as hidden (the same fix made the refused-capture row
    reachable)
- **A refused capture:** passed. With a tab on a host Feedbag has no permission for in front, a pick on the tab behind
  it was refused by Chrome. The page showed "Couldn't capture the screenshot. Pick the element again.", no form opened,
  and the draft did not change.

The table below stays as the checklist for a person repeating the run by hand in branded Chrome. The driver does not
reach these rows, so they need a person even when the driver passes: the page-console `fetch`, a second service, a port
taken by another program, an unwritable `.feedbag/` folder, "Chrome blocks the connection", a second monitor, and
judging the screenshot and close-up by eye.

## Set up

1. In the Feedbag repository, run `npm ci --ignore-scripts`, then `npm link` so the `feedbag` command is on your path.
2. Serve the fixture page: `npx --yes http-server test/fixtures/page -p 5173`, or any static server on port 5173.
3. In a scratch project folder, run `feedbag start`. Note the pairing code it prints.
4. In Chrome, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked**, and pick `extension/`.
   Confirm the extension id is `ohmlmlnefbockljlmajpbjjiekpfcgbb`.
5. Open `http://localhost:5173/`, open the Feedbag popup, and enter the pairing code. The popup should say "Paired with
   {project}."
6. In the scratch project, run the `claude mcp add` line that `feedbag start` printed.

## The success criterion, end to end

- [ ] On the fixture page, pick the **Place order** button and comment "Make this button's text larger." Send it. The
      toast says "Sent 1 comment to {project}."
- [ ] In the scratch project, `.feedbag/batches/<id>/` holds `batch.json` and two images. The screenshot shows the button
      outlined and numbered 1. The close-up shows the button with no outline.
- [ ] Ask Claude Code: "Check Feedbag for pending feedback." It lists the batch, reads it, opens the screenshot by its
      path, finds the button in the fixture's source without asking which one was meant, and resolves the batch with a
      note.

## Edge cases

| Done | Condition | What to do | Expected |
| --- | --- | --- | --- |
| [ ] | A lost reply, then a re-send | Covered by automated test `client.test.js` "gives a draft refused as already resolved a fresh id" and `store.test.js` re-send table | Tests pass |
| [ ] | Double-clicking Send | Make one comment, double-click Send quickly | One batch folder appears |
| [ ] | The service rejects the pairing, or an impostor answers | Run `feedbag new-code`, then try to send | Popup shows "Not paired. Feedbag couldn't confirm the service on this computer. If it's running, enter its pairing code." and keeps the draft |
| [ ] | A request from another extension | Covered by automated test `server.test.js` "gives every failed check the same empty 404" (wrong Origin) | Tests pass |
| [ ] | A web page or other program tries to reach the service | From the fixture page's devtools console, run `fetch("http://127.0.0.1:47821/v1/project", {method: "POST"})` | The request fails or gets an empty 404; nothing is saved |
| [ ] | Nothing listening | Stop `feedbag start`, open the popup | Send reads "No Feedbag service running" and is disabled |
| [ ] | Chrome blocks the connection | Only if the U0 spike showed this is distinguishable | The "Chrome blocked" message, with the draft kept |
| [ ] | A second service | Run `feedbag start` in a second folder while the first runs | "A Feedbag service is already running for {project} ({dir}). Stop it first." and exit code 1 |
| [ ] | The port is taken by another program | Stop Feedbag, run `node spike/server.js`, then `feedbag start` | "Port 47821 is in use by another program. Free it and start again." |
| [ ] | A page script tries to touch a comment, or fakes a click | While the form is open, run `document.querySelector("feedbag-overlay")` in the page console, and dispatch a synthetic `click` on the button | The overlay's contents are not reachable, and the synthetic click makes no pick |
| [ ] | The pick is a link, button, or form control | Pick **Terms and conditions**, then **Place order** | Neither navigates nor shows the fixture's alert |
| [ ] | The target is under an invisible layer | Hover "Text under an invisible layer", press ↓ | The outline moves to the text beneath the layer |
| [ ] | The target only shows while hovered | Hover **Account ▾** so the menu opens, press Alt+Shift+F without moving the pointer, then click **Sign out** | The menu item is picked and the screenshot shows the menu open |
| [ ] | The element is larger than the window | Pick the tall gradient block | The outline covers the visible part, and `batch.json` has `"extends_past_window": true` |
| [ ] | Capture fails | Start picking, then switch to another window before clicking (if Chrome allows) | "Couldn't capture the screenshot. Pick the element again." and no comment |
| [ ] | The page reloads while the form is open | Type in the form, then press Cmd+R in the page | The popup shows the comment with what was typed |
| [ ] | An embedded frame | Hover the example.com frame | The label says "embedded frame, picked as a whole"; the picked comment has `"embedded_frame": true` |
| [ ] | A Chrome internal page | Open `chrome://settings`, press Alt+Shift+F, open the popup | Popup shows "Feedbag can't run on this page." |
| [ ] | An empty comment | Click Save with nothing typed | "A comment is required." |
| [ ] | Storage is full | Not practical by hand; covered by `draft.test.js` "leaves the draft untouched when a write fails" | Tests pass |
| [ ] | A batch over the size cap | Covered by `client.test.js` "refuses a draft over the size cap before sending" and `server.test.js` proven 413 | Tests pass |
| [ ] | Zoom or a second monitor | Pick at 50%, 100%, and 175% zoom, and on a display with a different density | Every outline lands on its element |
| [ ] | Instructions aimed at an AI in page content | Pick the "Hidden text" line | `get_batch` output has no zero-width or bidi characters, and the text sits under `page_content` |
| [ ] | A query string or fragment | Open `http://localhost:5173/?token=abc#step2` and pick anything | `batch.json` stores `http://localhost:5173/` |
| [ ] | User info, or hidden and password values | Pick the checkout form | `html_excerpt` shows `value="[redacted]"` for the hidden and password inputs |
| [ ] | The service stops mid-save | Covered by `store.test.js` "removes partial writes the service left behind" | Tests pass |
| [ ] | A second resolve, or two at once | Covered by `store.test.js` and `mcp.test.js` resolve tests | Tests pass |
| [ ] | A batch that does not exist, or a path outside the folder | Ask Claude Code to call `get_batch` with `../../.claude` | "No such Feedbag batch: ..." listing the pending batches |
| [ ] | No feedback yet | In a new project, ask Claude Code to check Feedbag | "Nothing is pending in Feedbag for this project." |
| [ ] | The feedback folder cannot be written | `chmod 500 .feedbag/batches`, then send | The popup shows "Feedbag can't write to .feedbag in {project} (EACCES)." and keeps the draft |
