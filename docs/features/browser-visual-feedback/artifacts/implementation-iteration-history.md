# Implementation Iteration History: Browser Visual Feedback for Coding Agents (Feedbag)

How the implementation plan evolved across rounds. Committed decisions live in
[implementation-decision-log.md](implementation-decision-log.md), and the plan lives in
[../feature-implementation-plan.md](../feature-implementation-plan.md).

Size: medium (three new components, three cross-component contracts, small auth surface). Round cap: 2.

## R1: Parallel specialist review

- **Specialists engaged:** software-architect (ARCH), adversarial-security-analyst (SEC), junior-developer (JD).
- **New input provided:** The feature specification and its companions, the research report, and
  `artifacts/.discovery-notes.md` (greenfield repository, no stack, no ADRs or standards).
- **Claim ledger:**

  | # | Claim | Ids | State |
  | --- | --- | --- | --- |
  | L1 | One language (JavaScript on Node 22+), one package, one `feedbag` binary with `start` and `mcp` subcommands sharing one batch-store module | ARCH-1, ARCH-2, JD-4 | Evidenced (OI-2 writer/reader contract; D12) |
  | L2 | No TypeScript or bundler; plain ES modules loaded unpacked | ARCH-1, JD-14 vs SEC-14 (TypeScript + esbuild as dev tooling) | Disputed |
  | L3 | Zero runtime dependencies except the official MCP SDK, pinned exactly at a version of 1.24.0 or later; lock file committed; install with scripts disabled | SEC-14, ARCH-1 | Evidenced (CVE-2025-66414 per SEC-14); Unverified: SDK API and version not inspectable |
  | L4 | Build order: OI-1 spike first, then shared protocol and store, service, agent tools, thin extension slice, remaining flows | ARCH-12, JD-1, JD-2 | Evidenced (OI-1 blocks transport; OI-2 splits work) |
  | L5 | OI-1 spike checks: no prompt for a worker POST, Origin value, ID stable across folders, proof header readable, large POST time, distinguishable fetch errors, content-script fetch blocked | ARCH-12, JD-2 | Unverified (no browser available); disposition: not reachable with granted tools; the spike itself is the verification |
  | L6 | If OI-1 fails, more than the listed sections break: the helper Chrome launches has no project folder, so D10 needs re-planning | JD-2 | Evidenced (D10 / Decision:) |
  | L7 | Second-instance detection uses a lock file in the user settings folder, never a network query | JD-3, SEC-5, ARCH-9 | Evidenced (T2 forbids unauthenticated answers) |
  | L8 | Pairing code must be a high-entropy key, never a short code; the code itself is never transmitted | SEC-1, ARCH-4 | Evidenced (offline brute force path); forms differ (160-bit `FB1-` vs 100-bit 4x5 groups) |
  | L9 | Mutual check: extension proves first with timestamp, nonce, and HMAC; service proves on its response; one identical empty 404 for every failure | SEC-2, ARCH-5 | Evidenced; forms differ (SEC MACs a body hash, ARCH does not) |
  | L10 | Send re-proves the service immediately before the batch POST, and the batch reply must carry a valid proof | SEC-3, ARCH-6 | Evidenced |
  | L11 | The extension cannot tell "pairing rejected" from "impostor on the port"; map any unproven reply to "Not paired" | SEC-4, ARCH-10 | Evidenced (T2 identical rejections); conflicts with the spec's impostor row |
  | L12 | Secret storage: service settings folder with owner-only permissions; extension keeps the key in local extension storage only, never synced | SEC-5, ARCH-9 | Evidenced (spec Out of Scope; D26) |
  | L13 | Extension messaging surface: no external connections, single-use pick token, form asks the background for its pick, content script may only report picks | SEC-6, ARCH-3 (T6) | Evidenced (D27, T6) |
  | L14 | Residual: a page can steal focus from the framed form; record it, and save-and-close the form on blur | SEC-7 | Unverified (no browser); disposition: verification not attempted; not build-blocking |
  | L15 | Symlinks in the feedback folder can redirect deletes and writes outside it; check every folder level before writing and deleting | SEC-8 | Evidenced (D11 cleanup + D28) |
  | L16 | Agent tools build image paths only from the id and fixed names, never from file contents; resolve uses an exclusive link so the first wins | SEC-9, ARCH-7 | Evidenced |
  | L17 | Untrusted marking is structural (JSON fields under a page-content key), not text delimiters; strip invisible Unicode; per-field length caps | SEC-10, ARCH-7, ARCH-8, JD-16 | Evidenced; cap values differ (html 2000 vs 1000; url 2048 vs 2000) |
  | L18 | Store page address as origin plus path, dropping user info; redact hidden and password input values in HTML excerpts | SEC-11 | Evidenced (D29 rationale) |
  | L19 | On-disk layout: `.feedbag/` with its own `.gitignore`, staging folder, `batches/<id>/`, rename for visibility | ARCH-7, SEC-8, JD-6, JD-12 | Evidenced; names differ between proposals |
  | L20 | T4: service-only digest of the received draft compares content | ARCH-3, ARCH-6 | Evidenced (T4) |
  | L21 | T4 contradiction: use a revision counter instead of comparing content | JD-9 | Anecdotal (assumes both sides must agree on a byte form) |
  | L22 | T1 contradiction: host permission only for `127.0.0.1`, drop `localhost` | ARCH-3, SEC-14 | Evidenced (localhost may resolve to IPv6; service accepts only 127.0.0.1) |
  | L23 | T2 contradiction (message order): service must not send a nonce first | SEC-2 | Closed by Pass C: T2 / Technical detail says "for example" and "The exact exchange is part of the OI-3 contract"; ARCH-3 reads it the same way |
  | L24 | Agent tools take the project folder as an explicit argument; setup line uses the agent's local scope so nothing is committed; resolve is not auto-approved | ARCH-9, JD-5, SEC-9 | Evidenced; Unverified: current `claude mcp add` syntax not inspectable |
  | L25 | No image resizing in v1; T3 rescaling clause never fires | ARCH-3, JD-10 | Evidenced (D5 close-up covers small detail) |
  | L26 | Draft storage: local extension storage with unlimited storage; images written before the draft record | ARCH-11, SEC-14, JD-11 | Evidenced; Unverified: quota and warning text |
  | L27 | Minimal manifest: activeTab, scripting, storage, unlimitedStorage; one host permission; framed form with dynamic URL; fixed key | ARCH-11, SEC-14 | Evidenced |
  | L28 | Test posture: contract examples double as fixtures; unit tests for coordinate math, address stripping, resend table; manual run-through on a fixture page; browser automation deferred | ARCH-12, JD-13, JD-17 | Evidenced; JD-13 names test-engineer as a handoff |
  | L29 | Deferred: TypeScript/bundler, browser automation, setup reprint command, draft index file, image resizing, service logging, lint/publishing, second package, batch MACs, renderer-storage hardening, occlusion check | ARCH YAGNI-1..8, SEC-12, SEC-13, SEC-7 | YAGNI candidates |

- **Open Questions raised:**
  - OQ-1: TypeScript and a bundler, or plain JavaScript (L2).
  - OQ-2: Which pairing code form (L8), which handshake form (L9), which on-disk names (L19), which cap values (L17).
  - OQ-3: The impostor row in the spec says "No Feedbag service running", but the extension cannot distinguish it from a
    rejected pairing (L11). This touches a committed spec behavior.
  - OQ-4: T4 revision counter versus content digest (L20, L21).
  - OQ-5: T1 host permission narrowing (L22).
- **Spec-maturity tags:**
  - plan-level: L1 to L10, L12 to L20, L24 to L29.
  - spec-level: L6 (OI-1 fallback breaks D10; re-tagged as an Assumption by the facilitator), L11 (impostor row). 2
    findings from 3 specialists; below the 5-finding threshold.
  - T#-contradiction: L22 on T1 (ARCH, SEC). L21 on T4 (JD) was initially counted, which tripped the gate on the first
    pass. The facilitator pointed out that L21's premise is refuted by L20 (the service alone computes the digest, so no
    second component agrees on a byte form), which is the same Pass C closure applied to L23. Applied consistently, L21 is
    closed, one contradiction remains, and **the gate does not trip.** L23 on T2 was closed by Pass C before counting.
- **Contract pinning:** N. Each contract has competing concrete proposals but none is committed yet: the pairing code
  grammar, the request and response proof headers, the send request and reply bodies, the on-disk batch layout and
  `batch.json`, the resolution record, the agent tool outputs, the CLI signature, and the settings and lock files.
  Becomes OQ-2.
- **Facilitator review (gate-trip pass):** The discussion-facilitator found: T1's narrowing changes no spec behavior
  (refinement; confirm the single permission still gets the exemption in the OI-1 spike); L21 should be closed like L23,
  after which the gate does not trip; a missed inconsistency between the spec's lost-reply row (refuse when resolved) and
  D24/T4 (return the batch when unchanged); L11 is a genuine but small spec gap needing a ruling on one message; L6 is
  conditional and belongs to system-architect only if the spike fails, and OI-1's re-plan list should name D10; L18's
  input redaction is new captured-data behavior needing a spec ruling; L3's CVE is single-source; L14's blur behavior is
  a YAGNI candidate; test-engineer and behavioral-analyst were named but not engaged. Its open questions were OQ-A
  (count L21?), OQ-B (unchanged re-send of a resolved batch), OQ-C (pairing-rejected vs impostor message), OQ-D (input
  redaction), OQ-E (OI-1 list names D10).
- **Resolution source:**
  - OQ-A: evidence (Pass C applied consistently; T4 / Technical detail plus ARCH-6). Gate does not trip.
  - OQ-B: evidence. D24 / Decision: returns the existing batch for an unchanged re-send. The spec row was clarified to
    "whether that batch is pending or resolved", and T4 updated to match. The digest is computed by the service over the
    JSON it parsed, and the extension re-sends the stored draft unchanged, so there is no false change.
  - OQ-C: spec owner ruling under the user's standing delegation of spec decisions ("making all the decisions for me").
    Both cases show one message: "Not paired. Feedbag couldn't confirm the service on this computer. If it's running,
    enter its pairing code." Spec Edge Cases, User Interactions, and spec D9 updated. "Nothing listening" keeps "No
    Feedbag service running".
  - OQ-D: spec owner ruling under the same delegation. Adopted: drop user name and password from addresses and redact
    hidden and password field values. Spec Edge Cases and spec D29 updated.
  - OQ-E: evidence. OI-1's re-plan list now names D10, Primary Flow step 1, and the second-service row.
  - OQ-1 (L2): evidence. Plain JavaScript, no TypeScript or bundler (YAGNI simpler-version; ARCH-1, JD-14 against SEC-14).
  - OQ-2 (contract forms): evidence, choosing per contract (see "Committed forms" below).
  - OQ-4 (T4): evidence. T4 confirmed with a service-only digest (ARCH-6). JD-9's counter rejected.
  - OQ-5 (T1): evidence. Narrowed to `http://127.0.0.1/*`; T2's Host check narrowed to `127.0.0.1:47821` to match.
    T1 and T2 annotated.
  - Synthesis reconciliations, labeled **synthesis (Step 8 evidence)** because they were settled while writing the plan,
    not in the loop: (1) the check order capped the body before the MAC while the send-reply table promised a proven
    413; reconciled by hashing bytes past the cap without keeping them (D-8). (2) The extension messaging surface,
    draft storage keys, the destination-mismatch message, the toast wording, the invalid-note tool reply, the
    unwritable-folder and loose-settings lines, and the suggested shortcut had rules but no literal form in R1; each
    was pinned from the committed rules (D-10, D-12, D-18, D-19, D-20, D-21, D-22, D-24). (3) `feedbag/picking-off`
    widens SEC-6's "content script may only report picks" by one report that cannot touch the draft (D-21). (4) The
    address rule is written as `protocol + "//" + host + pathname`, identical to origin plus path for http and https,
    so `file:` pages do not store `null` (D-17). (5) The replace path re-checks for `resolution.json` before its rename
    to narrow a replace-versus-resolve race no specialist raised (D-15).
- **Committed forms (synthesis input):**
  - Stack: plain JavaScript ES modules; Node 22 or later; one npm package `feedbag` with bin `feedbag`; tests with
    `node:test`; one runtime dependency, `@modelcontextprotocol/sdk`, pinned to an exact version of at least 1.24.0
    (SEC-14, single-source CVE), stdio transport only; lock file committed; install with `npm ci --ignore-scripts`;
    `@medv/finder` vendored at a pinned commit into `extension/vendor/` (MIT).
  - Layout: ARCH-2 (`extension/`, `extension/lib/protocol.js` shared with the service by relative import, `service/cli.js`,
    `server.js`, `store.js`, `settings.js`, `mcp.js`, `test/`).
  - Shared constants: `PORT = 47821`, `EXTENSION_ID` (32 chars `[a-p]`, generated in U0), `MAX_BODY_BYTES = 67108864`,
    `CLOCK_SKEW_MS = 30000`.
  - Pairing code: ARCH-4 grammar `^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){3}$` (100 bits), example
    `K7Q2M-9XH4T-RW3PZ-B8N6C`; input normalization from SEC-1 (uppercase, strip spaces and dashes, I and L to 1, O to 0);
    HMAC key is the UTF-8 bytes of the 20-character normalized code; the code is never transmitted, and pairing is only a
    proven request with the new key.
  - Request proof (SEC-2 grammar, applied to every request, all requests are POST per ARCH-5):
    `X-Feedbag-Auth: v1.<ts>.<en>.<mac>`, `ts` = Unix ms, `en` = 16 random bytes base64url no padding,
    `mac` = base64url(HMAC-SHA256(K, "feedbag-v1\nreq\n" + METHOD + "\n" + PATH + "\n" + ts + "\n" + en + "\n" +
    hex(SHA256(body)))).
  - Response proof: `X-Feedbag-Proof: v1.<mac>`, `mac` = base64url(HMAC-SHA256(K, "feedbag-v1\nres\n" + en + "\n" +
    status + "\n" + hex(SHA256(responseBody)))). The extension verifies before reading status or body.
  - Service check order (SEC-2): Host exactly `127.0.0.1:47821`; Origin present and exactly
    `chrome-extension://<EXTENSION_ID>`; header grammar; |now - ts| <= 30000; nonce unseen in a 60 s in-memory cache
    capped at 10,000; body streamed up to `MAX_BODY_BYTES`; constant-time MAC compare; record nonce. Key re-read from
    settings each request.
  - Minimal rejection: `404`, `Content-Length: 0`, no body, no CORS headers, no `Server` header, no proof; for every
    failure, unknown path, and `OPTIONS`. Bind 127.0.0.1 only.
  - Routes: `POST /v1/project` (empty body, reply `{"project":"<basename>"}`); `POST /v1/batches` (ARCH-6 body layout
    `feedbag-send/1`); Send re-runs `/v1/project` and aborts if the name differs from the button (SEC-3).
  - Send replies: ARCH-6 table (`saved`, `unchanged`, `replaced`, 409 `already_resolved`, 413 `too_large`, 400
    `invalid_batch`, 500 `cannot_write`), all carrying a proof. Unchanged returns the original reply regardless of
    resolution (OQ-B).
  - Draft digest: `"sha256:" + hex(SHA-256(JSON.stringify(parsed.draft)))`, computed by the service only; `draft_id` is
    `crypto.randomUUID()`, only ever a field inside `batch.json`, found by scanning.
  - On-disk format: ARCH-7 layout and worked examples (`.feedbag/.gitignore` = `*\n`, `.feedbag/.tmp/`,
    `.feedbag/batches/<id>/`, id grammar `^[0-9]{8}-[0-9]{6}-[a-z2-7]{4}$`, image grammar
    `^[0-9]+-(screenshot|closeup)-r[0-9]+\.png$`, `batch.json` `feedbag-batch/1`, `resolution.json`
    `feedbag-resolution/1` with `written_by: "agent"`), write rules (rename for new, revision files then rename for
    replace, exclusive link for resolve), plus SEC-8: lstat every folder level before writing or deleting, refuse
    symlinks or foreign ownership, cleanup deletes only grammar-matching real entries.
  - Agent tools: ARCH-8 names, inputs, and literal outputs (`list_pending`, `get_batch`, `resolve_batch`, "no such batch"
    reply), JSON output with the `notice` and `page_content` keys, image paths built only from id and fixed names then
    realpath-checked (SEC-9), resolve note capped at 2,000 characters.
  - Field caps (SEC-10/ARCH-6 reconciled, enforced by the extension at capture and by the service on write; agent tools
    strip invisible characters again): text 500, selector 500, html_excerpt 1000, url 2048, note 2000; styles limited to
    ARCH-6's key list; strip Unicode tag characters, bidi controls, zero-width characters, and C0 controls except newline.
  - Address and redaction: `origin + pathname` (SEC-11); hidden and password input `value` attributes replaced with
    `[redacted]`.
  - CLI: ARCH-9 (`feedbag start`, `feedbag code`, `feedbag new-code`, `feedbag mcp <project-dir>`), exit codes, literal
    startup text, refusal messages, setup line `claude mcp add --scope local feedbag -- feedbag mcp <abs-dir>`.
  - Settings: `${XDG_CONFIG_HOME:-~/.config}/feedbag/` (Windows `%APPDATA%\feedbag\`), directory 0700, files 0600,
    refuse to start if loose (SEC-5); `pairing.json` `{"v":1,"code":"…","paired":false}`; `running.json`
    `{"v":1,"pid":…,"project":"…","dir":"…"}`; agent tools never open this folder.
  - Extension: ARCH-11 manifest plus SEC-6 (`externally_connectable` empty, no external listeners, single-use pick
    token, form asks background for its pick, content script may only report picks, `isTrusted` check, window
    capture-phase listeners); key stored in local extension storage only; draft storage per ARCH-11.
  - Build order: ARCH-12 units U0 to U5; U0 spike checks from ARCH-12 plus JD-2's content-script check; if any of U0
    checks 1 to 3 fails, stop and hand OI-1 re-planning to system-architect.
- **YAGNI ledger (Step 7.5):**
  - TypeScript and a bundler: simpler-version; reopen when a drift bug passes tests that a type check would catch
    (ARCH YAGNI-1, R1).
  - Browser-automation tests: evidence; reopen when a picker or draft regression ships twice (ARCH YAGNI-2, R1).
  - Reprint-setup command: evidence; reopen when the developer misses the first-run instructions (ARCH YAGNI-3).
  - Draft-id index file: evidence; reopen when a measured scan exceeds 200 ms per send (ARCH YAGNI-4).
  - Image resizing to the model tier: evidence; reopen when the agent misreads outlined elements (ARCH YAGNI-5, JD-10).
  - Per-batch or rejection logging: speculative observability; reopen when the developer cannot tell whether a send
    arrived (ARCH YAGNI-6).
  - Lint, formatting, publishing, installer, CI: evidence; reopen when a second contributor appears (ARCH YAGNI-7).
  - Second package or workspaces: simpler-version; reopen when the tools need a separate release cadence (ARCH YAGNI-8).
  - MACs on stored batches: evidence; reopen when a forged batch is reported (SEC-12).
  - Renderer-storage hardening: evidence; reopen on a Chrome advisory (SEC-13).
  - Form occlusion check and save-and-close on blur: evidence; reopen when focus theft is shown in the spike or a manual
    run (SEC-7, facilitator).
  - Scope gate: every plan subsystem descends from the recorded boundary or is a necessity of it. Store publishing and
    auto-starting the agent stay cut (inherited from spec Cut for Scope). Nothing new cut.
- **Decisions produced:** D-1, D-2, D-3, D-4, D-5, D-6, D-7, D-8, D-9, D-10, D-11, D-12, D-13, D-14, D-15, D-16, D-17, D-18, D-19, D-20, D-21, D-22, D-23, D-24, D-25, D-26, D-27, D-28, D-29. D-1 to D-26 are full and D-27 to D-29 trivial; all were added this round, and none
  was changed afterwards because only one round ran.
- **Changed in plan:**
  - Outcome
  - User Stories
  - Constraints and Boundaries
  - Implementation Approach
  - Stack and repository layout
  - Shared constants
  - Pairing code
  - Mutual proof between extension and service
  - Service routes and the send request
  - Send replies and what the extension shows
  - Saved feedback on disk
  - Agent tools
  - Command line and startup text
  - Service settings and running record
  - Extension setup and draft storage
  - Work Units and Sequencing
  - Definition of Done
  - Testing Strategy
  - Security Posture
  - Risks and Assumptions
  - Deferred (YAGNI)
  - Open Items
  - Specialist Handoffs for Implementation
  - Sources and Plan Records
  - Recommendation
- **Next-step recommendation:** Go to synthesis. No plan-level question remains open, no handoff is required before
  synthesis (system-architect only if U0 fails; test-engineer at implementation), and the gate did not trip.

## Unaudited evidence classes

- Current Chrome behavior (Local Network Access for extensions, Origin on extension requests, unpacked extension IDs,
  readable custom response headers, storage quota, module support in injected scripts, OffscreenCanvas in workers),
  supporting the transport, manifest, and extension decisions (D-5, D-7, D-12, D-21, D-22, D-23, D-24). No specialist had a browser; the U0 spike verifies it.
- Current `@modelcontextprotocol/sdk` API and version, current `claude mcp add` syntax, and Claude Code tool naming,
  supporting the agent-tools and setup decisions (D-2, D-18, D-19). No specialist had network access.
