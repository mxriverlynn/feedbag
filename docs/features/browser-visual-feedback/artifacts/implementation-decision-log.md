# Implementation Decision Log: Browser Visual Feedback for Coding Agents (Feedbag)

Every implementation decision committed while planning Feedbag. Behavioral and implementation statements live in
[../feature-implementation-plan.md](../feature-implementation-plan.md); this file records the question, rationale,
evidence, and rejected alternatives for each decision. Round-by-round history, including the R1 claim ledger (L1 to L29)
and the specialist identifiers cited here (ARCH-# for software-architect, SEC-# for adversarial-security-analyst, JD-#
for junior-developer), lives in [implementation-iteration-history.md](implementation-iteration-history.md).

Only one round ran (R1). Every decision below was driven by it. Where a decision rests on a form or message the
specialists did not propose verbatim and synthesis had to pin to close a contract, its Evidence says
"pinned at synthesis".

## Trivial decisions

- D-27: Pairing key kept in local extension storage <a id="d-27-pairing-key-kept-in-local-extension-storage-only"></a>
  only. The extension stores the normalized code under the `pairing` key in `chrome.storage.local`, never in synced
  storage (settled by spec D26 and spec Out of Scope, "nothing off the developer's machine"; L12). — Referenced in plan:
  Extension setup and draft storage.
- D-28: Service binds 127.0.0.1 only. The HTTP listener binds the IPv4 <a id="d-28-service-binds-127001-only"></a>
  loopback address and nothing else (settled by spec D8 and T2). — Referenced in plan: Mutual proof between extension
  and service.
- D-29: Element positions recorded in screenshot <a id="d-29-element-positions-recorded-in-screenshot-pixels"></a>
  pixels. `element_box` is the CSS rectangle multiplied by `devicePixelRatio` read at capture time, clamped to the
  image (settled by spec T3). — Referenced in plan: Service routes and the send request.

## Full decisions

### D-1: Plain JavaScript on Node 22 in one package

- **Question:** What language, runtime, and packaging does a greenfield repository use for three cooperating programs?
- **Decision:** Plain JavaScript ES modules, no TypeScript and no bundler. Node 22 or later. One npm package named
  `feedbag` with one binary `feedbag` carrying the `start`, `code`, `new-code`, and `mcp` subcommands. `node:http` for
  the service and `node:test` for tests. The extension loads unpacked from `extension/` with no build step. Form pinned
  in the plan's [Stack and repository layout](../feature-implementation-plan.md#stack-and-repository-layout).
- **Rationale:** The writer and reader of the batch format must share code (spec OI-2), which one language and one
  package make trivial. A build step adds nothing the fixture tests do not already guard, and unpacked loading needs
  plain files.
- **Evidence:** L1 (ARCH-1, ARCH-2, JD-4); L2 (ARCH-1, JD-14); `.discovery-notes.md` (no stack exists); spec OI-2.
- **Rejected alternatives:**
  - TypeScript with esbuild as dev tooling (SEC-14). Rejected under the YAGNI simpler-version test: plain modules plus
    one shared protocol module and contract fixtures cover the same drift risk with no build step (OQ-1 resolution).
  - Separate packages for the service and the agent tools. Rejected because they share the store module and nothing
    needs a separate release (ARCH YAGNI-8).
- **Specialist owner:** software-architect
- **Revisit criterion:** A contract drift bug passes the tests that a type check would have caught.
- **Dissent (if any):** SEC-14 preferred TypeScript with esbuild for type safety at the contract seams. Recorded under
  disagree-and-commit; the revisit criterion above is the reopening path.
- **Driven by rounds:** R1
- **Dependent decisions:** D-2, D-3, D-26
- **Referenced in plan:** Stack and repository layout; Deferred (YAGNI)

### D-2: One pinned runtime dependency and scriptless installs

- **Question:** What may the package depend on, and how is it installed?
- **Decision:** Exactly one runtime dependency, `@modelcontextprotocol/sdk`, pinned to an exact version of 1.24.0 or
  later, stdio transport only. `package-lock.json` committed. Install with `npm ci --ignore-scripts`. `@medv/finder`
  (MIT) vendored into `extension/vendor/finder.js` at a pinned commit recorded in the file header. No other runtime
  dependencies.
- **Rationale:** Each dependency is supply-chain surface on a tool that writes into projects an AI agent trusts. The
  SDK is the one piece not worth re-implementing; 1.24.0 is the version SEC-14 cites as fixing CVE-2025-66414.
- **Evidence:** L3 (SEC-14, ARCH-1). The CVE claim is single-source. Unverified: could not inspect the SDK's current
  API, versions, or the CVE advisory, because no specialist had network access.
- **Rejected alternatives:**
  - An HTTP framework for the service. Rejected because two routes on `node:http` need none (ARCH-1).
  - A floating version range for the SDK. Rejected because a range admits unreviewed releases (SEC-14).
  - Writing an MCP stdio server by hand. Rejected because the SDK owns the protocol framing and its upgrades.
- **Specialist owner:** adversarial-security-analyst
- **Revisit criterion:** A new advisory affects the pinned SDK version, or the GitHub advisory for CVE-2025-66414 names
  a fixed version other than 1.24.0.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-18
- **Referenced in plan:** Stack and repository layout; Security Posture

### D-3: Repository layout with one shared protocol module

- **Question:** Where does each program live, and how do the extension and service share contract code?
- **Decision:** `extension/` (manifest, background, content script, form, popup), `extension/lib/protocol.js` imported
  by the service through a relative path, `extension/vendor/finder.js`, `service/` (`cli.js`, `server.js`, `store.js`,
  `settings.js`, `mcp.js`), and `test/` with `test/fixtures/`. `protocol.js` uses only `crypto.subtle`,
  `crypto.getRandomValues`, and `TextEncoder`, which both Node 22 and Chrome provide. Form pinned in
  [Stack and repository layout](../feature-implementation-plan.md#stack-and-repository-layout).
- **Rationale:** The shared module must sit inside `extension/` because Chrome loads only that folder. Restricting it to
  Web APIs common to both runtimes lets one file serve both, so the proof and validation code cannot drift.
- **Evidence:** L1 (ARCH-2); committed forms "Layout: ARCH-2".
- **Rejected alternatives:**
  - Copy the protocol code into each side. Rejected because two copies are exactly the drift the contracts must avoid.
  - A shared folder outside `extension/`. Rejected because an unpacked extension cannot load files outside its folder.
- **Specialist owner:** software-architect
- **Revisit criterion:** A Web API used by `protocol.js` behaves differently in Node and Chrome in a test.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-4, D-14, D-26
- **Referenced in plan:** Implementation Approach

### D-4: Shared constants

- **Question:** Which values must the extension, service, and agent tools agree on, and where are they defined?
- **Decision:** Defined once in `protocol.js`: `PORT = 47821`, `HOST = "127.0.0.1:47821"`, `EXTENSION_ID` matching
  `^[a-p]{32}$` (computed in U0 from the manifest key and committed with it), `MAX_BODY_BYTES = 67108864`,
  `CLOCK_SKEW_MS = 30000`, `NONCE_TTL_MS = 60000`, `NONCE_CACHE_MAX = 10000`, and
  `CAPS = { text: 500, selector: 500, html_excerpt: 1000, url: 2048, note: 2000 }`. Pinned in
  [Shared constants](../feature-implementation-plan.md#shared-constants).
- **Rationale:** Every one of these is read by more than one program. One definition is the simplest way to keep them
  equal.
- **Evidence:** Committed forms "Shared constants"; spec D10 (one fixed port), T5 (fixed ID). `HOST`, the nonce values,
  and `CAPS` are lifted from the committed check order and caps into the constants file at synthesis.
- **Rejected alternatives:**
  - A configurable port. Deferred in the spec (Choosing a different port) because no conflict has been reported.
  - A runtime-discovered extension ID. Rejected because the service must know the ID before accepting anything (spec D26).
- **Specialist owner:** software-architect
- **Revisit criterion:** U0 check 3 fails (the ID is not stable), or U0 check 5 forces a smaller body cap.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-6, D-7, D-8, D-11, D-16, D-22
- **Referenced in plan:** Shared constants

### D-5: Build order gated by the U0 Chrome spike

- **Question:** In what order is the feature built, given that spec OI-1 blocks the transport?
- **Decision:** U0 spike, then U1 shared protocol and store, then U2 service and U3 agent tools (parallel), then U4 thin
  extension slice, then U5 remaining flows. U0 runs the seven checks pinned in
  [Work Units and Sequencing](../feature-implementation-plan.md#work-units-and-sequencing). If check 1, 2, or 3 fails,
  work stops and OI-1 re-planning goes to system-architect. Check 7 decides whether the "Chrome blocked" message exists.
- **Rationale:** Everything after U0 assumes the direct connection. A day spent proving it first avoids building a
  transport that Chrome refuses.
- **Evidence:** L4 (ARCH-12, JD-1, JD-2); L5 (ARCH-12, JD-2); L6 (JD-2: the fallback breaks spec D10); spec OI-1.
  Unverified: could not inspect current Chrome behavior, because no specialist had a browser; U0 is the verification.
- **Rejected alternatives:**
  - Build the shared store first, because it does not depend on the transport. Rejected because the store's first
    consumer (the service) would be re-planned if U0 fails, and U1 also needs `EXTENSION_ID` from U0.
  - Build native messaging from the start. Rejected because spec D8 keeps it as the fallback, needing per-OS setup.
- **Specialist owner:** software-architect; system-architect owns the re-plan if U0 fails.
- **Revisit criterion:** Any of U0 checks 1 to 3 fails.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-12, D-22
- **Referenced in plan:** Constraints and Boundaries; Work Units and Sequencing; Definition of Done

### D-6: Pairing code format and key derivation

- **Question:** What does the pairing code look like, and how does it become a key without ever being sent?
- **Decision:** Display grammar `^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){3}$` (100 bits), example
  `K7Q2M-9XH4T-RW3PZ-B8N6C`. Input normalization: uppercase, remove spaces and dashes, I and L become 1, O becomes 0,
  then match `^[0-9A-HJKMNP-TV-Z]{20}$`. The HMAC key is the UTF-8 bytes of the 20-character normalized code. The code
  is never transmitted; pairing is one proven `POST /v1/project` with the new key. Malformed input sends nothing and
  shows the spec's "Not paired" message. Pinned in [Pairing code](../feature-implementation-plan.md#pairing-code).
- **Rationale:** An impostor on the port can capture a proven exchange and guess keys offline, so the key needs high
  entropy (L8). 100 bits is far beyond offline guessing and still types as four short groups.
- **Evidence:** L8 (SEC-1, ARCH-4); ARCH-4 grammar; SEC-1 normalization; spec D26.
- **Rejected alternatives:**
  - SEC-1's 160-bit `FB1-` prefixed code. Rejected because 100 bits already defeats offline guessing and the shorter
    form is easier to type.
  - A short numeric code. Rejected because a captured exchange could be brute-forced offline (L8).
  - Sending the code to the service to pair. Rejected because an impostor on the port would receive it (spec D9, T2).
  - A separate pairing-rejected message for malformed input. Rejected at synthesis to avoid copy the spec does not
    define; the spec's "Not paired" message already tells the developer to enter the code.
- **Specialist owner:** adversarial-security-analyst
- **Revisit criterion:** Developers report mistyping codes often enough to want a shorter form, or a cryptanalytic
  result lowers the effective strength of HMAC-SHA256 keys of this size.
- **Dissent (if any):** None after resolution; SEC-1's longer form is recorded as a rejected alternative.
- **Driven by rounds:** R1
- **Dependent decisions:** D-7, D-20, D-27
- **Referenced in plan:** Pairing code; Security Posture

### D-7: Request and response proof headers

- **Question:** How do the extension and service prove to each other that they hold the key?
- **Decision:** Request header `X-Feedbag-Auth: v1.<ts>.<en>.<mac>`, grammar
  `^v1\.([0-9]{13})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$`, with
  `mac = base64url(HMAC-SHA256(K, "feedbag-v1\nreq\n" + METHOD + "\n" + PATH + "\n" + ts + "\n" + en + "\n" + hex(SHA-256(body))))`.
  Response header `X-Feedbag-Proof: v1.<mac>`, grammar `^v1\.([A-Za-z0-9_-]{43})$`, with
  `mac = base64url(HMAC-SHA256(K, "feedbag-v1\nres\n" + en + "\n" + status + "\n" + hex(SHA-256(responseBody))))`.
  Every request is `POST`. The extension verifies the response proof before reading status or body. Worked exchange in
  [Mutual proof between extension and service](../feature-implementation-plan.md#mutual-proof-between-extension-and-service).
- **Rationale:** The extension proves first, so the service answers nothing to an unproven caller. The response MAC
  over the request's nonce means a squatter on the port cannot forge an answer. Hashing the body into the request MAC
  stops a captured header from being reused with a different body.
- **Evidence:** L9 (SEC-2, ARCH-5); L10 (SEC-3, ARCH-6); L23 (T2's message order is an example, closed in Pass C);
  spec T2.
- **Rejected alternatives:**
  - ARCH-5's three-header form without a body hash. Rejected because it leaves the body unbound to the proof.
  - A service-supplied nonce first, as in T2's example. Rejected because it makes the service answer before the caller
    proves anything (SEC-2); T2 marks that exchange as an example only.
  - A session token after one handshake. Rejected because it adds state with no need; every request is self-proving.
- **Specialist owner:** adversarial-security-analyst
- **Revisit criterion:** U0 check 4 shows the response header is unreadable, which would move the proof into the body.
- **Dissent (if any):** None after resolution.
- **Driven by rounds:** R1
- **Dependent decisions:** D-8, D-10, D-11, D-12
- **Referenced in plan:** Mutual proof between extension and service; Security Posture

### D-8: Service check order and the single rejection reply

- **Question:** In what order does the service check a request, and what does any failure look like?
- **Decision:** Method and path, then Host exactly `127.0.0.1:47821`, then Origin exactly
  `chrome-extension://<EXTENSION_ID>`, then header grammar, then `|now - ts| <= 30000`, then nonce unseen (60 s cache,
  at most 10,000 entries, new requests rejected when full), then the body read while hashing (at most
  `MAX_BODY_BYTES` kept, the rest hashed and discarded), then the MAC verified with the key re-read from settings, then
  the nonce recorded. Every failure, unknown path, and `OPTIONS` gets `404`, `Content-Length: 0`, no body, no CORS
  headers, no `Server` header, no proof. Pinned in
  [Mutual proof between extension and service](../feature-implementation-plan.md#mutual-proof-between-extension-and-service).
- **Rationale:** Cheap checks run before any body work, and nothing about the service leaks before the MAC passes (spec
  Edge Cases, "the same minimal reply"). Hashing past the cap lets an oversized send from the real extension still get
  a proven 413 instead of a silent 404.
- **Evidence:** L9 (SEC-2); committed forms "Service check order" and "Minimal rejection"; spec T2. The hash-past-the-cap
  rule is pinned at synthesis to reconcile the check order (body capped before the MAC) with the proven 413 reply in
  D-11, which needs the MAC verified.
- **Rejected alternatives:**
  - Reject over-cap bodies with the minimal 404. Rejected because the real extension would see "Not paired" for an
    oversized batch, contradicting the spec's "the reason shown" row.
  - Evict the oldest nonce when the cache is full. Rejected because an evicted nonce still inside the 30 s window could
    be replayed; only proven requests enter the cache, so filling it needs the key.
  - Distinct status codes per failure. Rejected because they tell a caller why it failed (spec T2).
- **Specialist owner:** adversarial-security-analyst
- **Revisit criterion:** Hashing discarded bytes is measured to stall the service, or a caller is shown to tell
  failures apart by timing.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-12
- **Referenced in plan:** Mutual proof between extension and service; Definition of Done; Security Posture

### D-9: Service routes and the send request body

- **Question:** What routes does the service expose, and what does a send carry?
- **Decision:** `POST /v1/project` (empty body, reply `{"project":"<basename>"}`) and `POST /v1/batches` with the
  `feedbag-send/1` body: `{"format":"feedbag-send/1","draft":{"id":<uuid>,"comments":[...]}}`, each comment carrying
  `number`, `comment`, `created_at`, `url`, `viewport`, `element_box`, `extends_past_window`, `element` (`selector`,
  `tag`, `text`, `html_excerpt`, `styles`, `embedded_frame`), `screenshot_png`, `closeup_png` (raw base64, no `data:`
  prefix). Field rules and the full worked example are in
  [Service routes and the send request](../feature-implementation-plan.md#service-routes-and-the-send-request).
- **Rationale:** Two routes cover the spec's two coordinations with the service (project query and send). One body
  carrying the whole draft makes the send all or nothing (spec Coordinations).
- **Evidence:** Committed forms "Routes" (ARCH-5, ARCH-6, SEC-3); `.r1-contract-examples.md` send body; spec OI-3.
- **Rejected alternatives:**
  - Upload images separately from the comment record. Rejected because it breaks the all-or-nothing send.
  - Multipart form encoding. Rejected because JSON is what `protocol.js` already validates and hashes on both sides.
  - A `GET` for the project query. Rejected because every request is `POST` so one proof form covers all (ARCH-5).
- **Specialist owner:** software-architect
- **Revisit criterion:** U0 check 5 shows base64 JSON bodies cannot be sent within the 30 s worker limit at realistic
  draft sizes.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-10, D-11, D-13
- **Referenced in plan:** Service routes and the send request

### D-10: Send re-proves the service and rechecks the destination

- **Question:** What happens between the developer clicking Send and the batch POST?
- **Decision:** The draft locks, then the extension re-runs `POST /v1/project`. An unproven reply stops with "Not
  paired". A project name different from the one on the Send button stops the send, returns the draft to open,
  relabels the button, and shows "Feedbag is now serving {new}, not {old}. Check the destination and click Send again."
  The extension then checks the serialized size against `MAX_BODY_BYTES` and only then posts the batch.
- **Rationale:** The developer may restart the service in another project after opening the popup. Spec D23 promises
  the destination is shown before Send, so a changed destination must not be sent to silently.
- **Evidence:** L10 (SEC-3, ARCH-6); spec D23. The mismatch message is pinned at synthesis; the spec's error list does
  not cover this case.
- **Rejected alternatives:**
  - Send without re-checking. Rejected because the batch could land in a project the developer did not see (SEC-3).
  - Send and show the actual project afterwards. Rejected because spec F8 already rejected showing the destination only
    after saving.
- **Specialist owner:** software-architect; user-experience-designer to review the mismatch copy if engaged later.
- **Revisit criterion:** The developer reports the mismatch message as confusing, or a destination change is found to
  slip between the re-check and the POST.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** —
- **Referenced in plan:** Service routes and the send request

### D-11: Send replies

- **Question:** What does the service reply to each send outcome?
- **Decision:** `200 saved`, `200 unchanged` (the original save body, nothing written, whether pending or resolved),
  `200 replaced`, `409 already_resolved`, `413 too_large`, `400 invalid_batch`, `500 cannot_write`, each JSON and each
  carrying `X-Feedbag-Proof`. Success bodies are `{"result","project","batch","comments"}`; error bodies are
  `{"error","message"}`. The 413 message's MB is `Math.ceil(bytes / 1048576)`. Pinned as a table in
  [Send replies and what the extension shows](../feature-implementation-plan.md#send-replies-and-what-the-extension-shows).
- **Rationale:** One reply per row of the spec's lost-reply edge case, plus the size and write failures the spec
  requires a reason for.
- **Evidence:** Committed forms "Send replies" (ARCH-6); OQ-B resolution (unchanged returns the batch whether pending or
  resolved); spec Edge Cases lost-reply row and spec D24.
- **Rejected alternatives:**
  - Refuse an unchanged re-send of a resolved batch. Rejected in OQ-B because the spec row was clarified to return the
    same batch, and returning it writes nothing.
  - One generic failure reply. Rejected because the spec requires "the service's reason" in the popup.
- **Specialist owner:** software-architect
- **Revisit criterion:** A new spec behavior adds a send outcome.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-12
- **Referenced in plan:** Send replies and what the extension shows

### D-12: Extension maps every unproven reply to Not paired

- **Question:** How does the extension turn connection results and replies into the spec's messages?
- **Decision:** Connection refused shows "No Feedbag service running. Start one in your project folder." A Chrome
  block shows "Chrome blocked the connection to the Feedbag service." only if U0 check 7 shows it is distinguishable,
  and otherwise folds into the row above. Any reply with a missing or invalid proof, including the 404, shows "Not
  paired. Feedbag couldn't confirm the service on this computer. If it's running, enter its pairing code." Proven
  successes show the toast "Sent {comments} comments to {project}." Proven errors show their `message`; a 409 also
  gives the draft a fresh id. Pinned as a table in
  [Send replies and what the extension shows](../feature-implementation-plan.md#send-replies-and-what-the-extension-shows).
- **Rationale:** The extension cannot tell a rejected pairing from an impostor without trusting an unproven reply, so
  the spec now shows one message for both.
- **Evidence:** L11 (SEC-4, ARCH-10); OQ-C spec owner ruling under the user's standing delegation (spec Edge Cases and
  spec D9 updated); spec OI-1 ("fold the Chrome blocked error"). The toast wording is pinned at synthesis from spec
  User Interactions ("naming the project and the comment count").
- **Rejected alternatives:**
  - Keep the spec's original impostor message, "No Feedbag service running". Rejected in OQ-C because the extension
    cannot tell the cases apart, and "nothing listening" keeps that message for the connection-refused case.
  - Read the status of an unproven reply to pick a message. Rejected because it trusts whatever answers on the port.
- **Specialist owner:** software-architect
- **Revisit criterion:** U0 check 7 result, which decides whether the "Chrome blocked" row exists.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** —
- **Referenced in plan:** Send replies and what the extension shows; Definition of Done

### D-13: Service-only draft digest

- **Question:** How does the service tell an unchanged re-send from an edited one?
- **Decision:** `draft_digest = "sha256:" + hex(SHA-256(UTF-8(JSON.stringify(parsed.draft))))`, grammar
  `^sha256:[0-9a-f]{64}$`, computed only by the service over the JSON it parsed and stored in `batch.json`. `draft_id`
  is `crypto.randomUUID()`, stored only inside `batch.json`, and found by scanning every batch folder.
- **Rationale:** Only the service computes the digest, so no second component has to agree on a byte form. The
  extension re-sends the stored draft assembled in a fixed key order, so an unchanged draft gives the same digest.
- **Evidence:** L20 (ARCH-3, ARCH-6); OQ-4 and OQ-A resolutions; spec T4.
- **Rejected alternatives:**
  - A revision counter the extension increments on each edit (JD-9). Rejected because its premise, that both sides
    must agree on a byte form, does not hold when only the service hashes (OQ-A), and a counter adds state the
    extension must keep correct across restarts.
  - An index file mapping draft ids to batches. Deferred (ARCH YAGNI-4) until a scan is measured above 200 ms.
- **Specialist owner:** software-architect
- **Revisit criterion:** A test shows an unchanged stored draft producing a different digest on re-send.
- **Dissent (if any):** JD-9 preferred a revision counter. Recorded under disagree-and-commit; the revisit criterion
  above would reopen it.
- **Driven by rounds:** R1
- **Dependent decisions:** D-14
- **Referenced in plan:** Send replies and what the extension shows; Definition of Done

### D-14: On-disk feedback layout and file formats

- **Question:** What exactly does a saved batch look like on disk (spec OI-2)?
- **Decision:** `.feedbag/` holding `.gitignore` (exactly `*\n`), `.tmp/`, and `batches/<id>/` with id grammar
  `^[0-9]{8}-[0-9]{6}-[a-z2-7]{4}$` (UTC time of first save plus four random base32 characters), image grammar
  `^[0-9]+-(screenshot|closeup)-r[0-9]+\.png$`, `batch.json` (`feedbag-batch/1`) and `resolution.json`
  (`feedbag-resolution/1`, `written_by: "agent"`). Pages are grouped by distinct `url`, ordered by lowest comment
  number. Worked examples in [Saved feedback on disk](../feature-implementation-plan.md#saved-feedback-on-disk).
- **Rationale:** One folder per batch with presence-based status keeps the writer and reader independent and makes
  "visible" and "resolved" single atomic file events.
- **Evidence:** L19 (ARCH-7, SEC-8, JD-6, JD-12); `.r1-contract-examples.md` on-disk batch; spec D11, D13, D28, OI-2.
- **Rejected alternatives:**
  - A status field inside `batch.json` that the agent tools rewrite. Rejected because two writers of one file break
    "first resolution wins" and the service-only rule.
  - One shared index file of all batches. Rejected because every save and resolve would rewrite it.
  - Ids from the page title or address. Rejected by spec D28.
- **Specialist owner:** software-architect
- **Revisit criterion:** An agent other than Claude Code needs to read the folder without the tools (spec Deferred).
- **Dissent (if any):** None after the naming proposals were reconciled.
- **Driven by rounds:** R1
- **Dependent decisions:** D-15, D-18
- **Referenced in plan:** Saved feedback on disk; Definition of Done

### D-15: Write rules and feedback folder confinement

- **Question:** How are batches written, replaced, resolved, and cleaned up without partial states or writes outside
  the folder?
- **Decision:** New batch: write `.tmp/<id>/` then rename to `batches/<id>/`. Replace: write `-r<revision+1>` images,
  write `batch.json.tmp`, confirm `resolution.json` is absent (else 409), rename over `batch.json`, delete old revision
  images. Resolve: write `.tmp/res-<random>.json`, `link` to `resolution.json` (`EEXIST` means already resolved), unlink
  the temp file. Startup cleanup empties `.tmp/`, removes folders without `batch.json`, removes unreferenced files, and
  deletes only grammar-matching names. Before any write or delete, `lstat` every folder level and refuse symlinks or
  foreign ownership. Pinned in [Saved feedback on disk](../feature-implementation-plan.md#saved-feedback-on-disk).
- **Rationale:** Rename and link are atomic on one filesystem, which gives "visible only when whole" and "first resolve
  wins" without locks. Symlinks inside the project could otherwise redirect deletes and writes outside it.
- **Evidence:** L15 (SEC-8); L16 (SEC-9, ARCH-7); spec Edge Cases rows for a stopped service and double resolve. The
  re-check for `resolution.json` before the replace rename is pinned at synthesis to narrow the replace-versus-resolve
  race (plan Risks R6).
- **Rejected alternatives:**
  - Write files in place and flag completion. Rejected because a crash leaves a visible partial batch.
  - Lock files between the service and the agent tools. Rejected because rename and link give the same guarantees with
    no lock to leak.
- **Specialist owner:** adversarial-security-analyst (confinement); software-architect (atomicity)
- **Revisit criterion:** `.feedbag/` is found on a filesystem where `link` or rename is not atomic, or the replace
  race is observed.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-18
- **Referenced in plan:** Saved feedback on disk; Definition of Done; Security Posture

### D-16: Structural page-content marking with caps and character stripping

- **Question:** How is page-derived content kept from reading as instructions to the agent?
- **Decision:** Everything from the page sits under `page_content` keys, with the fixed `notice` string at the top of
  each batch. Page-content strings first have Unicode tag characters, bidi controls, zero-width characters, and C0
  controls except newline removed (regex pinned in the plan), then are cut to `CAPS` in code points (text 500, selector
  500, html_excerpt 1000, url 2048; resolve note 2000). Styles are limited to twelve named keys. The extension applies
  this at capture, the service on write, and the agent tools strip again on output. Pinned in
  [Saved feedback on disk](../feature-implementation-plan.md#saved-feedback-on-disk).
- **Rationale:** Text delimiters can be imitated by page text; a JSON key cannot. Invisible characters hide
  instructions from the developer reviewing a batch.
- **Evidence:** L17 (SEC-10, ARCH-7, ARCH-8, JD-16); spec D14 and the prompt-injection Edge Cases row.
- **Rejected alternatives:**
  - Text delimiters around page content. Rejected because page text can contain the delimiter (SEC-10).
  - ARCH's larger html cap (2000) and SEC's url cap (2000). Rejected in reconciliation: 1000 characters of HTML is enough
    to locate an element with less injection surface, and 2048 avoids cutting real paths.
  - Rejecting a send whose page content is over a cap. Rejected because page content the developer does not control
    would block their feedback; truncation keeps the send.
- **Specialist owner:** adversarial-security-analyst
- **Revisit criterion:** The agent fails to locate elements because an excerpt or selector was truncated, or a new
  invisible-character injection technique is published.
- **Dissent (if any):** None after reconciliation.
- **Driven by rounds:** R1
- **Dependent decisions:** D-18
- **Referenced in plan:** Saved feedback on disk; Security Posture

### D-17: Address and field-value redaction

- **Question:** What part of the page address and picked HTML is stored?
- **Decision:** Address: `u.protocol + "//" + u.host + u.pathname` (origin plus path for http and https), dropping
  user name, password, query, and fragment; the service re-applies the rule on write. HTML excerpt: on a clone, the
  `value` attribute of every `input` of type `hidden` or `password` becomes `[redacted]` before serializing. Worked
  examples in [Saved feedback on disk](../feature-implementation-plan.md#saved-feedback-on-disk).
- **Rationale:** Credentials in addresses and hidden-field tokens would otherwise sit in the project and go to the
  agent's model provider (spec D29, F24).
- **Evidence:** L18 (SEC-11); OQ-D spec owner ruling under the user's standing delegation (spec D29 and Edge Cases
  updated). The `protocol + host` form instead of `origin` is pinned at synthesis so `file:` pages do not store
  `null` as their origin; it is identical to origin plus path for http and https.
- **Rejected alternatives:**
  - Keep the full address. Deferred in the spec until the agent cannot tell pages apart.
  - Redact every input value. Rejected because visible field values can be what the developer is commenting on.
- **Specialist owner:** adversarial-security-analyst
- **Revisit criterion:** A captured excerpt is found carrying a secret in another attribute or element type.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** —
- **Referenced in plan:** Saved feedback on disk; Security Posture

### D-18: Agent tool names inputs and outputs

- **Question:** What tools does the agent call, with what inputs, and what do they return (spec OI-4)?
- **Decision:** MCP server `feedbag` over stdio, started by `feedbag mcp <project-dir>`. `list_pending` (input `{}`),
  `get_batch` (input `{"batch": string}`, one text item: notice, blank line, `batch.json` with `file` replaced by an
  absolute `path`, plus `status` and `resolution`), `resolve_batch` (input `{"batch": string, "note": string}`, note
  required, non-empty, at most 2,000 characters). Literal outputs, including the empty list, already-resolved, invalid
  note, and "no such batch" replies, are in [Agent tools](../feature-implementation-plan.md#agent-tools). Image paths
  are built only from the id and grammar-matching names, then `realpath`-checked. The tools never open the settings
  folder.
- **Rationale:** Explicit project folder argument means the tools never guess where they are. Paths rather than inline
  images follow spec D12. Plain-text outputs read the same in any agent.
- **Evidence:** L16 (SEC-9, ARCH-7); L24 (ARCH-9, JD-5, SEC-9); ARCH-8 outputs; spec D12, D13, D28, OI-4. The invalid
  note reply is pinned at synthesis. Unverified: could not inspect the current MCP SDK API or Claude Code tool naming,
  because no specialist had network access.
- **Rejected alternatives:**
  - Read the project folder from the process working directory. Rejected because the agent may launch the tools from
    another directory (ARCH-9).
  - Return images inline in tool results. Rejected by spec D12 as the default.
  - Structured JSON-only results with no text. Rejected because the notice must read as prose before the data.
- **Specialist owner:** software-architect
- **Revisit criterion:** U3 shows Claude Code cannot open a screenshot by the returned path (plan Assumption A7).
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-19
- **Referenced in plan:** Agent tools; Definition of Done

### D-19: CLI commands startup text and exit codes

- **Question:** What does the developer type and see, and how does the CLI signal outcomes?
- **Decision:** `feedbag start`, `feedbag code`, `feedbag new-code`, `feedbag mcp <project-dir>`. Exit `0` normal stop,
  `1` start refused, `2` usage error. Literal startup text, refusal lines, the unwritable-folder line, and the setup
  line `claude mcp add --scope local feedbag -- feedbag mcp <abs-dir>` are in
  [Command line and startup text](../feature-implementation-plan.md#command-line-and-startup-text). An unwritable
  `.feedbag/` does not stop the service.
- **Rationale:** Local scope keeps the agent setup out of committed project configuration, and resolve is not
  auto-approved, so Feedbag never approves the agent's actions on the developer's behalf (spec D25).
- **Evidence:** L24 (ARCH-9, JD-5, SEC-9); ARCH-9 CLI and output; spec D10, D25, D26 and the second-service and port
  rows. The unwritable-folder wording is pinned at synthesis. Unverified: could not inspect current `claude mcp add`
  syntax, because no specialist had network access.
- **Rejected alternatives:**
  - Project scope for the setup line. Rejected because it writes a shared file other contributors would commit.
  - Exiting when `.feedbag/` is unwritable. Rejected because the spec says the service reports it and rejects batches.
  - A command that edits the agent's configuration itself. Rejected by spec D25.
- **Specialist owner:** software-architect
- **Revisit criterion:** U3 finds the `claude mcp add` syntax has changed.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** —
- **Referenced in plan:** Command line and startup text

### D-20: Service settings folder and running record

- **Question:** Where do the pairing code and the running-service record live, and how is a second instance detected?
- **Decision:** `${XDG_CONFIG_HOME:-~/.config}/feedbag/` (Windows `%APPDATA%\feedbag\`), folder `0700`, files `0600`,
  start refused on macOS and Linux if looser. `pairing.json` is `{"v":1,"code":"<20 normalized chars>","paired":bool}`.
  `running.json` is `{"v":1,"pid":<int>,"project":"<basename>","dir":"<abs path>"}`, written after binding and deleted
  on normal stop. On `EADDRINUSE`, a live pid in `running.json` means "already running", otherwise "port in use".
  Writes are temp file plus rename. Pinned in
  [Service settings and running record](../feature-implementation-plan.md#service-settings-and-running-record).
- **Rationale:** A network query to detect a running service would need an unauthenticated answer, which T2 forbids.
  The bound port is the real lock; the file only names who holds it.
- **Evidence:** L7 (JD-3, SEC-5, ARCH-9); L12 (SEC-5, ARCH-9); spec D10, D26, T2. The loose-permission refusal text is
  pinned at synthesis.
- **Rejected alternatives:**
  - Ask the running service over HTTP. Rejected because T2 forbids answering unproven callers.
  - Keep the code in the project folder. Rejected by spec D26 (outside every project).
  - Treat `running.json` as a lock acquired before binding. Rejected because a crash would leave a stale lock; binding
    is the real exclusion.
- **Specialist owner:** adversarial-security-analyst
- **Revisit criterion:** Windows support is exercised and `%APPDATA%` permissions prove inadequate (plan Risks R7).
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-19
- **Referenced in plan:** Service settings and running record; Security Posture

### D-21: Extension messaging surface

- **Question:** Which parts of the extension may say what to whom, so page scripts cannot drive it?
- **Decision:** Envelope `{"type":"feedbag/<name>", ...}`; the background ignores any sender whose `sender.id` is not
  its own. Senders outside `chrome-extension://<EXTENSION_ID>/` (content scripts) may send only `feedbag/pick` and
  `feedbag/picking-off`. The form frame (`form.html#<token>`) claims its pick through a port named
  `feedbag-form:<token>`, single use, saving the last text on disconnect if non-empty. Popup messages, background to
  content-script messages, and every payload and reply are tabled in
  [Extension setup and draft storage](../feature-implementation-plan.md#extension-setup-and-draft-storage).
  Picks and Save act only on `isTrusted` events from capture-phase `window` listeners. `externally_connectable` is empty.
- **Rationale:** A content script runs beside page scripts and can be fed fake data, so it may only report picks. The
  form is an extension origin the page cannot read. The port disconnect covers the spec's "page reloads while the form
  is open" row.
- **Evidence:** L13 (SEC-6, ARCH-3); spec D27, T6, and the reload-with-form-open row. Message names, payload keys, and
  the port mechanism are pinned at synthesis from SEC-6's rules. `feedbag/picking-off` widens SEC-6's "content script may
  only report picks" by one report that cannot read or change the draft, so the toolbar icon can follow Escape.
- **Rejected alternatives:**
  - Pass the typed comment through the content script. Rejected because page scripts share its DOM (spec T6).
  - Let the content script request captures or sends directly. Rejected because a page could drive it (SEC-6).
  - Handle Escape-to-stop entirely in the content script with no report. Rejected because the toolbar icon would show
    picking on after it stopped.
- **Specialist owner:** adversarial-security-analyst
- **Revisit criterion:** Focus theft or a forged pick is shown in U0 or a manual run-through.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-24
- **Referenced in plan:** Extension setup and draft storage; Security Posture

### D-22: Minimal extension manifest with a fixed key

- **Question:** What permissions and manifest entries does the extension declare?
- **Decision:** Permissions `activeTab`, `scripting`, `storage`, `unlimitedStorage`; host permission
  `http://127.0.0.1/*`; module service worker `background.js`; popup `popup.html`; command `toggle-picking` with
  suggested key `Alt+Shift+F`; `form.html` web-accessible with `use_dynamic_url`; empty `externally_connectable`; fixed
  `key` generated in U0. Full manifest in
  [Extension setup and draft storage](../feature-implementation-plan.md#extension-setup-and-draft-storage).
- **Rationale:** `activeTab` gives capture and injection only after the developer acts, avoiding all-sites access. The
  fixed key keeps the ID stable for the service's Origin check (spec T5).
- **Evidence:** L27 (ARCH-11, SEC-14); spec T1, T5, T6, D4. The suggested shortcut is pinned at synthesis; the developer
  can rebind it in Chrome.
- **Rejected alternatives:**
  - `<all_urls>` host permission for capture. Rejected because `activeTab` covers capture after a user gesture with a
    much smaller install warning.
  - Declared content scripts on every page. Rejected because injection on demand touches only the tab being reviewed.
- **Specialist owner:** adversarial-security-analyst
- **Revisit criterion:** U0 check 1 or 3 fails, or `activeTab` proves insufficient for capture after navigation
  within a picking session.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-21
- **Referenced in plan:** Extension setup and draft storage; Security Posture

### D-23: Loopback narrowed to the IPv4 address only

- **Question:** Spec T1 listed `127.0.0.1` and `localhost` host permissions and T2 accepted three Host values. Which
  are needed?
- **Decision:** Only `http://127.0.0.1/*` in `host_permissions`, and only `Host: 127.0.0.1:47821` accepted. T1 and T2
  are annotated "implementation planning, R1".
- **Rationale:** The extension always calls `127.0.0.1`, and `localhost` may resolve to IPv6 where the service does not
  listen. Accepting fewer Host values narrows DNS rebinding further. No spec behavior changes.
- **Evidence:** L22 (ARCH-3, SEC-14); OQ-5 resolution; facilitator review (refinement, confirm in U0).
- **Rejected alternatives:**
  - Keep `localhost` and `::1` as in T1 and T2. Rejected because nothing calls them and each widens the accepted surface.
- **Specialist owner:** adversarial-security-analyst
- **Revisit criterion:** U0 check 1 shows the Local Network Access exemption needs the `localhost` permission.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-8, D-22
- **Referenced in plan:** Mutual proof between extension and service; Extension setup and draft storage;
  Security Posture

### D-24: Draft storage in local extension storage

- **Question:** Where does the unsent draft live so it survives reloads and restarts?
- **Decision:** `chrome.storage.local` with `unlimitedStorage`. Keys: `draft`
  (`{"v":1,"id":<uuid>,"state":"open"|"sending","next_number":<int>,"comments":[...]}`, comments shaped as the send
  body without the two image fields), `img:<number>:screenshot` and `img:<number>:closeup` (base64 PNG), and
  `popup_error`. Only the background writes them. Images are written before the draft record that refers to them. A
  `sending` state found at worker start becomes `open`. Pinned in
  [Extension setup and draft storage](../feature-implementation-plan.md#extension-setup-and-draft-storage).
- **Rationale:** Writing images first means a crash never leaves a draft pointing at a missing image. One writer avoids
  races between the popup, form, and background. Storing comments in the send-body shape makes the re-sent draft
  byte-stable (D-13).
- **Evidence:** L26 (ARCH-11, SEC-14, JD-11); spec D15 and the storage-full row. Key names are pinned at synthesis.
  Unverified: could not inspect Chrome's current storage quota and install warning text, because no specialist had a
  browser.
- **Rejected alternatives:**
  - `chrome.storage.sync`. Rejected because it leaves the machine and its quota cannot hold screenshots (spec Out of
    Scope).
  - IndexedDB. Rejected because `chrome.storage.local` with `unlimitedStorage` is simpler and reachable from the
    service worker with no schema.
  - One record holding images inline. Rejected because every edit would rewrite every image.
- **Specialist owner:** software-architect
- **Revisit criterion:** U4 or U5 shows a storage write failing below expected draft sizes.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** D-13
- **Referenced in plan:** Extension setup and draft storage

### D-25: No image resizing in v1

- **Question:** Should the extension or service resize screenshots to the model's input size?
- **Decision:** No. Screenshots and close-ups are stored at capture resolution, so spec T3's rescaling clause never
  applies.
- **Rationale:** The un-annotated close-up already gives the agent small detail at full resolution.
- **Evidence:** L25 (ARCH-3, JD-10); spec D5, T3.
- **Rejected alternatives:**
  - Resize to the model tier with scaled coordinates. Deferred (ARCH YAGNI-5) until the agent misreads outlined
    elements.
- **Specialist owner:** software-architect
- **Revisit criterion:** The agent misreads outlined elements in practice.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** —
- **Referenced in plan:** Service routes and the send request; Deferred (YAGNI)

### D-26: Test posture with contract fixtures and a manual run-through

- **Question:** How is the feature tested with no existing test tooling?
- **Decision:** `node:test`. The plan's worked examples become `test/fixtures/` and drive unit tests of `protocol.js`
  and `store.js` (proof known-answer vector, re-send table, confinement, concurrent resolve), integration tests of the
  service over a real loopback socket, and of the agent tools through the SDK client. Unit tests cover coordinate math
  and the address rule. The extension is verified by a manual run-through on a fixture page with one line per spec
  Edge Cases row. Browser automation is deferred; test-engineer settles the browser test approach at U4.
- **Rationale:** The contracts are where drift would hurt, and fixtures test both sides against the same bytes.
  Browser automation has no regression history to justify it yet.
- **Evidence:** L28 (ARCH-12, JD-13, JD-17); JD-13 names test-engineer as a handoff.
- **Rejected alternatives:**
  - Browser automation from the start. Deferred (ARCH YAGNI-2) until a picker or draft regression ships twice.
  - A third-party test runner. Rejected because `node:test` adds no dependency (D-2).
- **Specialist owner:** software-architect until the test-engineer handoff at U4.
- **Revisit criterion:** A picker or draft regression ships twice, or test-engineer's U4 review recommends otherwise.
- **Dissent (if any):** None.
- **Driven by rounds:** R1
- **Dependent decisions:** —
- **Referenced in plan:** Implementation Approach; Testing Strategy
