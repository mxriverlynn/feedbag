# Loopback HTTP with Mutual Proofs Between the Extension and the Service

- **Status:** accepted. U0 checks 1 to 4 passed on Chrome for Testing 158.0.8127.88, the current stable version, run
  headless (see the plan's OI-1 results and [`spike/README.md`](../../spike/README.md)).
- **Date Created:** 2026-11-27 08:41
- **Last Updated:** 2026-11-27 10:05

## Context

The Chrome extension has to deliver comments and screenshots to the feedback service, a program running on the same
computer. The obvious route is an HTTP request to a port on `127.0.0.1`. That route has a catch: a local port is not
private. Any web page you visit can make your browser send requests to `127.0.0.1`. Another program on your computer can
also take the port first and pretend to be the service, an "impostor". So a local port needs its own proof of who is
talking.

Whether Chrome lets an extension reach a local port at all is also in question. Chrome's **Local Network Access** rule
asks permission before web pages talk to local addresses. The claim that extensions are exempt comes from a single
secondary source. It quotes Google's guide as saying they are "currently" allowed (research A20). Chrome 156 removed the
enterprise opt-out for that rule, so the policy is still moving.

## Decision Drivers

- No web page, other extension, or other local program may submit feedback, read feedback, or learn that Feedbag is
  running (spec D9, T2).
- An impostor on the port must learn nothing, including the pairing code, and must be unable to pass as the service.
- Setup should be one command and one pasted code, with no installer or per-OS registration.
- The extension's background worker is stopped after 30 seconds idle and after a 30-second response, so each exchange
  must be short and self-contained.
- The Local Network Access exemption is an upstream dependency the project cannot negotiate.

## Considered Options

1. **Loopback HTTP with mutual HMAC proofs.** An HMAC-SHA256 is a signature only a holder of the pairing key can make.
   Every request carries `X-Feedbag-Auth`, a signature over the method, path, a timestamp, a one-time random value (a
   "nonce"), and a hash of the body. Every accepted reply carries `X-Feedbag-Proof`, a signature over that nonce, the
   status, and a hash of the reply body.
   - Pro: one command to start, one code to paste, no installer.
   - Pro: the service answers nothing until the caller proves itself, and the extension reads nothing until the reply
     proves itself.
   - Con: depends on the unverified Local Network Access exemption.
   - Con: the code rebuilds checks Chrome would otherwise provide: timestamps, a replay cache, origin pinning.
2. **Chrome native messaging.** Chrome launches a registered helper program and talks to it over standard input and
   output.
   - Pro: no port another program can take first, no pairing code, no clock skew, no replay cache. Chrome itself pins the allowed extension
     id. Most of option 1 exists to rebuild what this gives for free.
   - Pro: an official channel with no Local Network Access dependency, so it is less likely to break.
   - Con: a host manifest registered per operating system, and the extension id must stay fixed.
   - Con: Chrome owns the helper's lifetime, so the service can no longer be "started in the project folder" (spec D10),
     and replies to the extension are limited to 1 MB.
3. **A WebSocket to the local service.**
   - Pro: prove once at connection, then stream.
   - Pro: an open socket keeps the background worker alive during a long send.
   - Con: the same Local Network Access dependency as option 1, plus connection state the worker drops when suspended.
   - Con: nothing needs to be pushed back to the browser (spec Out of Scope).
4. **An unauthenticated local server with Host and Origin checks only.**
   - Pro: simplest to build and to debug.
   - Pro: Host and Origin checks alone stop ordinary web pages.
   - Con: any local program can submit feedback for the agent, which trusts the comment as an instruction.
   - Con: an impostor on the port receives every screenshot.

## Decision

We will use **loopback HTTP on `127.0.0.1:47821` with mutual HMAC proofs**. Native messaging is safer and more likely to
keep working, but it needs a per-OS installer and moves the service out of the project folder. That trade is not worth
making until Chrome shows the direct route fails. If any of U0 checks 1 to 3 (the checks in `spike/README.md` that this decision waits on) fail, this decision is reversed in favor of
native messaging, and `system-architect` re-plans the connection, as the plan's Specialist Handoffs section says.

The service checks each request in a fixed order. It stops at the first failure and sends the same reply for every
failure: an empty `404` with no body and no proof.

1. Method and path.
2. `Host` is exactly `127.0.0.1:47821`, which blocks DNS rebinding (a page making a hostile domain resolve to
   `127.0.0.1`).
3. `Origin` is exactly the extension's own `chrome-extension://` address.
4. The header grammar.
5. The timestamp is within 30 seconds.
6. The nonce has not been seen before.
7. The body hash.
8. The signature.

Distinct failure codes would tell an attacker which check it failed, so they are given up on purpose. The pairing code
itself is never sent. It is the HMAC key, so only signatures travel.

## Consequences

**Positive:**

- A web page cannot reach the service, because it cannot set an extension `Origin`. Other extensions fail the exact
  `Origin` check, and other programs cannot make a valid signature.
- An impostor learns nothing and cannot answer. The extension rejects any reply without a valid proof and shows "Not
  paired", and it never sends the code.
- Setup is `feedbag start` plus pasting the 20-character code once.

**Negative:**

- The whole transport rests on the unverified Local Network Access exemption. If Chrome blocks it or withdraws it later,
  no send works until the transport moves to native messaging. `protocol.js`, `store.js`, and `mcp.js` survive that
  change. `server.js`, `client.js`, and pairing do not.
- One identical 404 makes problems slow to diagnose. Clock skew, a rotated code, a wrong extension id, and a version
  mismatch all look like "Not paired".
- The fixed port allows one active project per computer. Switching projects means restarting the service, and another
  program on the port blocks Feedbag entirely.
- The nonce cache is in memory. After a restart, a captured request can be replayed within the 30-second window. A
  replayed send is harmless because an unchanged draft is saved once, but a replayed project query reveals the project
  name.
- `feedbag new-code` takes effect on the next request, with no grace period.

**Neutral:**

- The U0 run showed that a web page's own request to `127.0.0.1` still reaches the port; Chrome only hides the reply.
  That is the threat the exact `Origin` check and the request signature exist for.
- If U0 check 4 shows the response header cannot be read, the proof moves into the response body. The rest of the
  decision stands.

## Notes

| File | Purpose |
| --- | --- |
| `extension/lib/protocol.js` | Signs and verifies both proofs; holds `PORT`, `HOST`, `EXTENSION_ID` |
| `service/server.js` | The check order and the single rejection reply |
| `extension/lib/client.js` | Proves every request and verifies every reply before reading it |
| `extension/manifest.json` | One host permission, `http://127.0.0.1/*`, and the fixed key behind the extension id |
| `spike/README.md` | The U0 checks this decision waits on |
| `test/server.test.js` | Proves every failed check gets a byte-identical reply |

- See also [Plain JavaScript in One Package](./repo-plain-javascript-one-package.md) and
  [The Feedback Folder Is the Only Service-to-Agent Contract](./storage-feedback-folder-contract.md).
- Related docs: [implementation plan](../features/browser-visual-feedback/feature-implementation-plan.md) (decisions
  D-5 to D-8, D-23 and risks R1, R2, R5), [spec technical notes](../features/browser-visual-feedback/artifacts/feature-technical-notes.md)
  T1 and T2, and the [research report](../research/browser-visual-feedback-for-coding-agents.md).
