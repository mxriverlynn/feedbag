# How Feedbag Works

Feedbag lets a developer point at elements on a web page in Chrome, comment on each one, and hand the comments, with
marked-up screenshots, to a coding agent such as Claude Code that makes the changes.

This page is for developers and stakeholders who want to understand Feedbag's behavior before reading or changing its
code. For installation and commands, see the [README](../README.md).

- **Last Updated:** 2026-11-27 09:45

## Summary

You review your app in Chrome, click the elements you want changed, and type what should change. Feedbag takes a
screenshot with each element outlined and numbered, and sends the batch to a small service running in your project
folder. The service saves the batch as files in the project. Later, you ask Claude Code to check Feedbag. It reads each
comment with its screenshot, makes the change, and marks the batch resolved.

- Three programs work together: a Chrome extension, a feedback service you start with `feedbag start`, and agent tools
  (a small tool server Claude Code starts with `feedbag mcp`).
- Everything stays on your computer. The only thing that leaves it is what Claude Code itself sends to its model
  provider when it reads a batch.
- The extension and the service pair once with a code and then prove themselves to each other on every request, so no
  web page or other program can send or read feedback.
- **Status:** built, tested in Node, and run end to end in Chrome for Testing 158, including Claude Code changing the
  commented button. See
  [Project Status and Open Verifications](#project-status-and-open-verifications).
- The files to open first are listed in [Key Files](#key-files).

## How It Works

**The extension** does everything in the browser. When you start picking, it outlines whatever is under the pointer.
When you click, it takes a screenshot of the visible window right away, so hover states and open menus are captured. It
then draws a numbered outline on the element and keeps a close-up as well. A comment box opens beside the element. It
is an extension page in a frame, so the page's own scripts cannot read or change what you type. Saved comments collect
in one draft that survives reloads and restarts. The toolbar popup shows the draft grouped by page, and its Send button
names the project the draft will go to.

**The feedback service** is a small program you start in your project folder. It listens only on `127.0.0.1:47821`.
It answers only requests the paired extension has signed, and every other caller gets the same empty reply. When a
batch arrives, the service checks and cleans it. It writes the batch into a staging folder and then moves it into
place, so a half-written batch is never visible.

**The agent tools** are an MCP server: the standard way coding agents call local tools. Claude Code starts it and talks
to it over standard input and output. The tools read the project's `.feedbag/` folder directly, so they work even when
the service is stopped. They list pending batches, return one batch with its image paths, and record a resolution note.
Everything that came from the web page is marked as page content, apart from your comment, so the agent treats it as
data and never as an instruction.

## Architecture at a Glance

```mermaid
flowchart LR
    Page[Web page in Chrome] -->|you click an element| Ext[Feedbag extension]
    Ext -->|proven HTTP POST to 127.0.0.1:47821| Svc[Feedback service<br/>feedbag start]
    Svc -->|writes batch folders| Folder[(Project .feedbag/ folder)]
    Agent[Claude Code] -->|stdio MCP| Tools[Agent tools<br/>feedbag mcp]
    Tools -->|reads batches, writes resolutions| Folder
```

## Primary Flows

### Setting up once

**Trigger:** you install Feedbag and want to use it in a project. The [README](../README.md) holds the canonical install
steps; this is the same path in more detail.

1. **Install the command.** In the Feedbag repository, run `npm ci --ignore-scripts`, then `npm link`.
2. **Load the extension.** In `chrome://extensions`, turn on Developer mode, choose **Load unpacked**, and pick
   `extension/`.
3. **Start the service in your project.** Run `feedbag start` in the project folder. The first time, it prints the
   pairing code and a one-line `claude mcp add` command.
4. **Pair.** Paste the code into the Feedbag popup. The popup confirms by naming the project.
5. **Set up Claude Code.** Run the printed `claude mcp add --scope local feedbag -- feedbag mcp <project>` line once in
   that project.

**When it fails:**

- If another Feedbag service is running, `feedbag start` names its project and exits. If some other program holds
  the port, it says so and exits.
- If other users can read the settings folder, it prints the `chmod` command to fix it and exits.
- If the code doesn't pair, the popup says "Not paired" and keeps asking. See [Troubleshooting](#troubleshooting).

### Sending feedback

**Trigger:** you open the popup on a page and choose **Start picking**, or press Alt+Shift+F.

1. **Pick an element.** Hover to outline it. ↑ moves to the enclosing element, and ↓ moves back down, or to an element
   hidden under an invisible layer. The click picks the element and never reaches the page, so links don't navigate.
2. **Capture.** The screenshot is taken at the click, with an outline and number drawn on it, plus an un-annotated
   close-up.
3. **Comment.** Type the change and save. The comment joins the draft, and a numbered marker stays on the page.
4. **Send.** In the popup, click "Send N comments to {project}". The extension re-checks the service, sends the draft,
   and shows "Sent N comments to {project}".
5. **Saved.** The batch appears as `.feedbag/batches/<id>/` in the project, marked pending.

**When it fails:** the draft is always kept. If no service is running, Send says so. If the service can't prove itself,
the popup asks for the pairing code again. If the reply is lost after the batch was saved, sending again returns the
same batch instead of a duplicate.

### Acting on feedback

**Trigger:** you ask Claude Code "Check Feedbag for pending feedback."

1. **List.** `list_pending` shows the pending batches, oldest first.
2. **Read.** `get_batch` returns the notice, then the batch: each comment, its page, the element details, and the
   absolute paths of its screenshot and close-up, which Claude Code opens.
3. **Change.** Claude Code edits the code under its own permission settings. Feedbag approves nothing for you.
4. **Resolve.** `resolve_batch` records a note naming anything not completed. The batch leaves the pending list.

**When it fails:** an unknown or malformed batch id gets "No such Feedbag batch" with the pending list. A second resolve
of the same batch is refused, and the first note is kept.

## Configuration

Feedbag has no configuration file. The only environment variables it reads choose where the settings folder lives.
Everything else is fixed.

| Setting | Where | Value | Source |
| --- | --- | --- | --- |
| Settings folder | `${XDG_CONFIG_HOME:-~/.config}/feedbag/`, or `%APPDATA%\feedbag\` on Windows | `pairing.json`, `running.json`; folder `0700`, files `0600` | `service/cli.js` `defaultConfigDir`, `service/settings.js` |
| Feedback folder | `.feedbag/` in the folder `feedbag start` runs in | Has its own `.gitignore` containing `*` | `service/store.js` `initStore` |
| Port and limits | Fixed | See [Constants](#constants) | `extension/lib/protocol.js` |
| Shortcut | `chrome://extensions/shortcuts` | Alt+Shift+F toggles picking | `extension/manifest.json` |

## Error Handling

### Service

| Scenario | Reply | Behavior |
| --- | --- | --- |
| Any failed check (the list is in [Proving each side](#proving-each-side)) | `404`, empty, no proof | Nothing saved; the caller learns nothing |
| Body over 64 MiB | `413 too_large`, proven | "This batch is N MB. Feedbag accepts up to 64 MB." |
| Comment with no text, or bad fields | `400 invalid_batch`, proven | The message names the problem, e.g. "Comment 3 has no text." |
| An edited draft whose batch is resolved | `409 already_resolved`, proven | The extension gives the draft a fresh id |
| `.feedbag/` cannot be written | `500 cannot_write`, proven | "Feedbag can't write to .feedbag in {project} ({reason})." |
| Second `feedbag start`, or the port is taken | exit `1` | Names the project already served, or says another program holds the port |

### Extension

| Scenario | The popup shows |
| --- | --- |
| Nothing listening | "No Feedbag service running. Start one in your project folder." |
| Any reply without a valid proof | "Not paired. Feedbag couldn't confirm the service on this computer. If it's running, enter its pairing code." See [Troubleshooting](#troubleshooting). |
| The service now serves a different project | "Feedbag is now serving {new}, not {old}. Check the destination and click Send again." |
| A Chrome page | "Feedbag can't run on this page." |
| Capture failed | "Couldn't capture the screenshot. Pick the element again." |
| Storage full | "This comment wasn't saved." |

### Troubleshooting

#### The popup keeps saying "Not paired"

1. Run `feedbag code` and paste that code into the popup.
2. Check the extension id in `chrome://extensions` is `ohmlmlnefbockljlmajpbjjiekpfcgbb`. Another id means the
   manifest key was changed.
3. Check the computer's clock. A request more than 30 seconds off is rejected.

## Project Status and Open Verifications

All of the work units U0 to U5 in the [implementation plan](features/browser-visual-feedback/feature-implementation-plan.md)
are built, with 104 Node tests passing. Both browser verifications ran on 2026-11-27 in Chrome for Testing 158 (the
current stable version), headless:

1. **The U0 Chrome connection spike** ([`spike/README.md`](../spike/README.md)) passed. Chrome lets the extension reach
   `127.0.0.1` with no prompt, sends the expected `Origin`, and keeps the extension id stable.
2. **The run-through** ([`manual-run-through.md`](features/browser-visual-feedback/manual-run-through.md)) passed,
   including Claude Code finding and changing the commented button. It is automated in
   [`spike/browser-run/`](../spike/browser-run/README.md).

Still open: the run has not been repeated in branded Chrome with a visible window, and 50% or 175% page zoom and a
forced capture failure were not exercised. Re-run `spike/browser-run/` if Chrome changes its Local Network Access rules.

Verified during the build:

- The MCP SDK is pinned at 1.32.2, which includes every published advisory fix (plan risk R3).
- The printed `claude mcp add --scope local` line matches the installed `claude` CLI (plan risk R4).
- The agent tools answer over stdio through the real `feedbag mcp` command.

---

## Technical Reference

### Key Files

#### Extension

| File | Purpose |
| --- | --- |
| `extension/manifest.json` | Permissions, the one host permission, and the fixed key that sets the extension id |
| `extension/background.js` | Starts picking, captures and annotates, saves picks and comments, sends, updates the badge |
| `extension/content.js` | The picker on the page: outline, ↑/↓, swallowing clicks, reporting picks, markers |
| `extension/form.html`, `extension/form.js` | The framed comment form, reached by a single-use token |
| `extension/popup.html`, `extension/popup.js` | The popup: pairing, picking, the draft by page, Send and Discard |
| `extension/lib/protocol.js` | Shared constants, pairing code, proofs, field rules, cleaning, the draft digest |
| `extension/lib/client.js` | Talks to the service: pair, status, send |
| `extension/lib/draft.js` | The draft in extension storage |
| `extension/lib/geometry.js` | Maps an element's position onto the screenshot |
| `extension/vendor/finder.js` | `@medv/finder` 4.0.2, vendored, for unique CSS selectors |

#### Service and agent tools

| File | Purpose |
| --- | --- |
| `service/cli.js` | The `feedbag` command: `start`, `code`, `new-code`, `mcp` |
| `service/server.js` | The HTTP server: check order, the single rejection reply, the batch route |
| `service/store.js` | The `.feedbag/` layout: save, re-send, list, read, resolve, cleanup, confinement |
| `service/settings.js` | The pairing code and running record in your settings folder |
| `service/mcp.js` | The three agent tools |

### Constants

| Constant | Value | Description |
| --- | --- | --- |
| `PORT` | `47821` | The service's port on `127.0.0.1` |
| `EXTENSION_ID` | `ohmlmlnefbockljlmajpbjjiekpfcgbb` | Set by the public key in `extension/manifest.json` |
| `MAX_BODY_BYTES` | `67108864` | 64 MiB send limit |
| `CLOCK_SKEW_MS` | `30000` | How far a request's timestamp may drift |
| `NONCE_TTL_MS` | `60000` | How long a seen nonce is remembered |
| `NONCE_CACHE_MAX` | `10000` | Most nonces remembered at once |
| `CAPS` | `text 500, selector 500, html_excerpt 1000, url 2048, note 2000` | Field length caps, in code points |

### Implementation Notes

#### Proving each side

Every request carries `X-Feedbag-Auth: v1.<ts>.<nonce>.<mac>`. This is an HMAC-SHA256, keyed by the 20-character
pairing code, over the method, path, timestamp, nonce, and a SHA-256 of the body. Every accepted reply carries
`X-Feedbag-Proof: v1.<mac>` over the nonce, status, and a hash of the reply body. The code itself is never sent.

The service rejects a request when any of these checks fail, run in this order: method and path, `Host` exactly
`127.0.0.1:47821`, `Origin` exactly the extension's own address, the header grammar, a timestamp within 30 seconds, an
unseen nonce, the body hash, and the signature. See `signRequest`, `verifyRequest`, `signResponse`, and `verifyResponse`
in `extension/lib/protocol.js`. The service's check order is in `checkRequest` in `service/server.js`.

#### Saving, re-sending, and resolving

- **New draft:** a new draft id is written into `.feedbag/.tmp/<id>/`, then renamed into `batches/`.
- **Re-send:** a re-sent draft is matched by its id and a digest of its JSON. Unchanged returns the same batch. Changed
  and still pending writes the next revision. Changed and already resolved is refused.
- **Resolve:** a resolve links a temp file to `resolution.json`, so the first of two simultaneous resolves wins.
- **Startup cleanup:** removes partial writes, but leaves resolution staging files younger than a minute.

All of this is in `service/store.js`. The pinned formats are in the plan's
[Saved feedback on disk](features/browser-visual-feedback/feature-implementation-plan.md#saved-feedback-on-disk).

#### Untrusted page content

Page text, HTML, selectors, styles, and addresses are cleaned three times:

1. In `capturePick` in `extension/background.js`, at capture.
2. In `validateSendBody`, when the service writes the batch.
3. In `getBatchResult` in `service/mcp.js`, on output.

Each time, invisible characters are stripped, fields are capped, and hidden and password values are redacted. Addresses
keep only scheme, host, and path. See the
[untrusted-input standard](coding-standards/security-untrusted-input.md).

### Testing

Run `npm test`. It runs every `test/*.test.js` file with `node:test`.

- `test/protocol.test.js`, `test/page-content.test.js`, `test/send-body.test.js`: the shared protocol, with
  known-answer checks against `node:crypto`.
- `test/store.test.js`: the folder format, the re-send table, cleanup, and symlink refusals.
- `test/server.test.js`, `test/cli.test.js`, `test/settings.test.js`: the service over a real loopback socket.
- `test/mcp.test.js`: the agent tools through the SDK's own client.
- `test/client.test.js`, `test/draft.test.js`, `test/geometry.test.js`: the extension's logic, against the real service.
- `test/lib-portability.test.js`: no Node-only or Chrome-only API in `extension/lib/`.

The Chrome glue is checked by the manual run-through. See
[Tests Describe One Behavior with Real Collaborators](coding-standards/javascript-tests-behavior-with-real-collaborators.md).

## Related Documentation

### To understand why

- [Feature specification](features/browser-visual-feedback/feature-specification.md) - What Feedbag does and why
- [Research report](research/browser-visual-feedback-for-coding-agents.md) - The options this design came from
- [ADR: Plain JavaScript in One Package](adr/repo-plain-javascript-one-package.md) - Stack and shared code
- [ADR: Loopback HTTP with Mutual Proofs](adr/transport-loopback-http-mutual-proofs.md) - How the extension reaches the
  service 
- [ADR: The Feedback Folder Is the Only Service-to-Agent Contract](adr/storage-feedback-folder-contract.md) - How the
  service and the agent tools share work

### Before changing code

- [Implementation plan](features/browser-visual-feedback/feature-implementation-plan.md) - Every pinned format and the
  work units
- [Shared Modules in extension/lib Run Unchanged in Chrome and Node](coding-standards/javascript-shared-lib-runs-in-chrome-and-node.md)
- [Untrusted Input](coding-standards/security-untrusted-input.md)
- [Tests Describe One Behavior with Real Collaborators](coding-standards/javascript-tests-behavior-with-real-collaborators.md)
- [Manual run-through](features/browser-visual-feedback/manual-run-through.md) - The browser checks still to run
- [README](../README.md) - Install and commands
