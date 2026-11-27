# U0: Chrome connection spike

This throwaway spike answers spec OI-1: does current Chrome let the Feedbag extension reach a service on the same
machine? The implementation plan's work unit U0 gates on it. Checks 1 to 3 must pass for the planned design to stand.

## Results

Run on 2026-11-27 in Chrome for Testing 158.0.8127.88 (the current stable version), headless, on macOS arm64: checks 1
to 6 pass, and check 7 shows connection refused and a blocked fetch give the same error. The full results are under
OI-1 in the implementation plan. Re-run this spike in branded Chrome with a visible window if Chrome changes its Local
Network Access rules.

## Run it

1. Start the listener: `node spike/server.js`
2. In Chrome, open `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and choose `spike/extension/`.
3. Open any `http://` or `https://` page, click the spike's toolbar button, then **Run U0 checks**.
4. For check 3, copy `spike/extension/` to a second folder, load that copy instead, and confirm the extension id
   matches `ohmlmlnefbockljlmajpbjjiekpfcgbb`.
5. Record each result, with the Chrome version, under OI-1 in
   `docs/features/browser-visual-feedback/feature-implementation-plan.md`.

## The checks

| # | Check | Pass when |
| --- | --- | --- |
| 1 | A POST from the service worker to `127.0.0.1:47821` succeeds with no prompt | Status 200 and no permission prompt appears |
| 2 | The request carries `Origin: chrome-extension://<id>` | The popup and the listener log show the extension's own origin |
| 3 | The id is the same when loaded from two different folders | Both loads show `ohmlmlnefbockljlmajpbjjiekpfcgbb` |
| 4 | The `X-Feedbag-Proof` response header is readable | The popup reports PASS |
| 5 | A 50 MB POST completes in under 30 seconds | The popup reports PASS with the time |
| 6 | A fetch from a content script is blocked | The popup reports PASS |
| 7 | "Connection refused" and "blocked by Chrome" give different errors | Compare the error text from check 7 with any error from check 1 |

If check 1, 2, or 3 fails, stop and hand the connection design to `system-architect`, as the plan's Specialist Handoffs
section says.

The extension id is derived from the public key in `manifest.json`: the first 32 hex characters of the SHA-256 of the
key's DER bytes, with each hex digit mapped to a letter from `a` to `p`. The real extension uses the same key.
