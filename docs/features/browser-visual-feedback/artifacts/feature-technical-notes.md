# Feature Technical Notes: Browser Visual Feedback for Coding Agents (Feedbag)

Mechanics that are load-bearing for behaviors in [../feature-specification.md](../feature-specification.md) and cannot
be found in the repository, which is empty. Research citations refer to
`docs/research/browser-visual-feedback-for-coding-agents.md`.

## T1: Chrome's local-network rule and extensions

- **Context:** Primary Flow step 10, the Edge Cases row for Chrome blocking the connection, and OI-1. Whether the
  extension can reach the service at all depends on this.
- **Technical detail:** Since Chrome 142, Local Network Access prompts before web pages make requests to loopback or
  private addresses. WebSockets were added in Chrome 147, and the enterprise opt-out was removed in Chrome 156 (research
  A19, A20, A21). Google's adoption guide, as quoted by a secondary source, says extensions with host permissions are
  "currently" allowed to make local network requests (research A20, single-source). The extension must therefore make
  the request from its background service worker with `http://127.0.0.1/*` and `http://localhost/*` in
  `host_permissions` (narrowed to `http://127.0.0.1/*` only during implementation planning, R1, because the extension
  never calls `localhost`), never from a content script, which is treated as cross-origin (research A18). The service worker
  is stopped if a response takes longer than 30 seconds (research A17), so the service must reply within that window.
  If the exemption is withdrawn, the fallback is native messaging: a host manifest per OS, a fixed extension ID in
  `allowed_origins`, and a 64 MiB extension-to-host message limit (research A16).
- **Supports decisions:** D8
- **Driven by findings:** F25
- **Referenced in spec:** Primary Flow; Edge Cases and Failure Modes; Open Items

## T2: Mutual checks between extension and service

- **Context:** Primary Flow step 10, the Coordinations row for mutual proof, and the Edge Cases rows for web pages,
  other extensions, and impostor programs. The promise that nothing but the paired pair can exchange or learn anything
  depends on these checks together.
- **Technical detail:** Binding to 127.0.0.1 does not stop a browser page from sending requests, and cross-origin rules
  only stop the page reading the response (research A23). The service applies three checks on every request, including
  the pairing check and the project query, before doing anything else:
  1. The Host header names the loopback address the extension uses (`127.0.0.1:<port>`; narrowed from `127.0.0.1`,
     `localhost`, `::1` during implementation planning, R1). This blocks DNS rebinding.
  2. The Origin header equals exactly `chrome-extension://<fixed extension id>` (see T5).
  3. The request proves knowledge of the pairing secret.

  Any failure gets one identical minimal response with no body detail. In the other direction, the extension must not
  send the secret itself to whatever answers on the port. Use a challenge-response (for example an HMAC over a
  service-supplied nonce, answered by the service over an extension-supplied nonce) so an impostor on the port learns
  nothing and cannot pass as the service. The exact exchange is part of the OI-3 contract.
- **Supports decisions:** D9
- **Driven by findings:** F22, F23
- **Referenced in spec:** Primary Flow; Edge Cases and Failure Modes; Coordinations

## T3: Converting element positions to screenshot pixels

- **Context:** Primary Flow step 5 and the Edge Cases row for zoom and monitor changes. The outline lands on the element
  only if positions are converted correctly.
- **Technical detail:** Element bounds from the page are viewport-relative CSS pixels. The visible-tab screenshot is in
  device pixels. Multiply by `devicePixelRatio`, read at capture time, because page zoom and moving the window to another
  display change it (research A14, A7). The element position recorded for the agent is in the stored screenshot's own
  pixel space, matching Anthropic's guidance to give absolute pixel coordinates on the image as sent (research A34). If
  the service or tools resize an image, recorded coordinates must be scaled with it.
- **Supports decisions:** D5, D31
- **Driven by findings:** F3
- **Referenced in spec:** Primary Flow; Edge Cases and Failure Modes

## T4: Recognizing a draft that was already saved

- **Context:** The Edge Cases row for a lost send reply, and the Coordinations send row. No duplicate pending batch may
  appear when a send is retried.
- **Technical detail:** The extension assigns each draft a random identity when its first comment is saved, and sends it
  with the batch. The service records the identity in the saved batch (OI-2) and, on receiving a known identity,
  compares content. Unchanged content returns the existing batch's reply without writing, whether the batch is pending
  or resolved. Changed content replaces the
  saved batch in one all-or-nothing write while it is still pending. If the saved batch is resolved, the service refuses
  with a distinct reply, and the extension gives the draft a fresh identity so the next send saves as a new batch. Because the service only marks a batch visible after
  all files are written, a re-send arriving after a crash finds no visible batch and saves normally.
- **Supports decisions:** D24
- **Driven by findings:** F10
- **Referenced in spec:** Edge Cases and Failure Modes; Coordinations

## T5: A stable identity for a locally loaded extension

- **Context:** The Edge Cases row for another extension's requests, and First-time pairing. Pairing must keep working
  across reloads.
- **Technical detail:** An unpacked extension's ID is derived from its folder path unless the manifest carries a fixed
  `key`. Ship the manifest with a fixed public key so the ID is the same wherever the extension is loaded, and build
  that ID into the service as the only accepted Origin (T2). Without this, moving or re-cloning the extension changes
  the ID and every request is rejected. Unverified in this run: the research did not cover Chrome's unpacked-ID rules
  directly (research A16 says only that the ID must stay fixed), so plan-implementation should confirm.
- **Supports decisions:** D9, D26
- **Driven by findings:** F18
- **Referenced in spec:** Edge Cases and Failure Modes

## T6: Keeping the comment form out of the page's reach

- **Context:** Primary Flow step 6 and the Edge Cases row for page scripts. Page scripts must not be able to read or
  alter the developer's comment, or fake a pick.
- **Technical detail:** A shadow root keeps page styles out but is not a security boundary, even in closed mode
  (research A13). Host the comment form in an extension-owned page embedded as a frame in the reviewed page, so the
  page's scripts cannot reach its contents across the origin boundary, and pass the saved text to the extension
  directly rather than through the page. Act only on user-generated input events, so synthetic events dispatched by
  page scripts cannot make a pick or trigger Save. Send lives only in the extension popup (D22). On-page markers and
  hover labels carry no secrets and may stay in the page.
- **Supports decisions:** D27
- **Driven by findings:** F19
- **Referenced in spec:** Primary Flow; Edge Cases and Failure Modes
