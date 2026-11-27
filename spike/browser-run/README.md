# Browser run

These throwaway drivers run Feedbag in Chrome for Testing, the automation build of current stable Chrome. `u0.mjs`
runs the U0 connection checks. `run.mjs` runs the extension, service, and agent tools end to end on the fixture page,
covering the browser rows of the [manual run-through](../../docs/features/browser-visual-feedback/manual-run-through.md).

They are not part of `npm test`. The plan defers browser automation, and `test-engineer` settled at U4 that these stay
hand-run. `run.mjs` prints `PASS` or `FAIL` for its ten regression rows and exits nonzero if any fails.

Run it on three occasions:

- Before a release.
- When Chrome's stable version changes.
- After any change to `extension/*.js`.

It needs Chrome for Testing, fixed ports 5173 and 47821, and, for `HEADED=1`, a visible window that takes focus.

## Run it

1. From this folder, install the driver's one dependency: `npm install --ignore-scripts`.
2. Download Chrome for Testing: `npx @puppeteer/browsers install chrome@stable`. Note the printed path.
3. From the repository root, with port 47821 free, run
   `node spike/browser-run/run.mjs "<Chrome for Testing path>" "$PWD"`. Use `u0.mjs` the same way for the U0 checks.

Set `HEADED=1` to run in a visible window. That brings Chrome for Testing to the front, because macOS stops animation
frames in a window it treats as hidden.

Each line of output names a check and what it saw.
