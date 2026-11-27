---
paths:
  - "extension/lib/**/*.js"
---

# Shared Modules in extension/lib Run Unchanged in Chrome and Node

- **Status:** accepted
- **Date Created:** 2026-11-27 08:41
- **Last Updated:** 2026-11-27 09:20
- **Applies To:**
  - Any module under `extension/lib/`. The extension loads these modules, and Node imports them, either from `service/`
    or from `test/`.

**Rules in this standard:**

1. [Use only APIs both runtimes provide](#use-only-apis-both-runtimes-provide)
2. [Pass storage and the network in, never reach for them](#pass-storage-and-the-network-in-never-reach-for-them)

## Introduction

This standard covers the code in `extension/lib/`. Chrome loads that code as part of the unpacked extension, and Node
loads it when the service, the agent tools, or the test suite import it. Every line there must work in both.

### Purpose

- **Primary:** keep one implementation of each contract the extension and the service share. `protocol.js` holds the
  pairing code, both proofs, the send-body rules, the field caps, and the cleaning functions. The service imports it, so
  the two sides cannot disagree.
- **Secondary:** the extension's own logic (`geometry.js`, `draft.js`, `client.js`) stays runtime-neutral, so the Node
  test suite runs the exact code the extension runs, without a browser.

### Scope

JavaScript ES modules in `extension/lib/`. The Chrome glue (`background.js`, `content.js`, `form.js`, `popup.js`) and
the Node programs in `service/` are outside it.

## When to Apply

1. **Does the extension use this code, and does Node import it too?** Node imports count from `service/` or from
   `test/`. A test suite that runs the code in Node is a real second consumer.
   - If yes, it belongs in `extension/lib/`. Continue.
   - If only the Chrome glue uses it and no test imports it, see "When NOT to Apply".
2. **Does it need an API only one runtime has?** Examples are `chrome.*`, `Buffer`, `process`, `require`, `node:`
   modules, `document`, and `window`.
   - If no, write it in `extension/lib/` under the rules below.
   - If yes, pass that capability in as an argument, the way `draft.js` takes `storage` and `client.js` takes `fetch`.
     If that is not possible, keep the code out of `extension/lib/`.

**Verification step:** run `npm test`. `test/lib-portability.test.js` scans every file under `extension/lib/` for the
runtime-specific APIs above, ignoring comments and the contents of strings, and fails naming the file.

## When NOT to Apply

- **Code that touches the page, the tab, or the canvas.** Picker events, popup rendering, tab capture, and drawing the
  outline belong in the Chrome glue files. Keep them there, written directly against Chrome's APIs.
- **Code only the service runs.** File I/O, settings, and the HTTP server belong in `service/`, and use Node APIs
  directly.
- **A helper only one file uses.** Keep it inline in that file. Moving it into `extension/lib/` adds a module with one
  consumer.

## Background

Chrome loads an unpacked extension only from its own folder, so shared code must sit inside `extension/`. The service
imports it with `../extension/lib/...`. The project has no build step
([ADR: Plain JavaScript in One Package](../adr/repo-plain-javascript-one-package.md)), so nothing translates Node-only
or Chrome-only calls for the other side. A stray `Buffer` call passes every Node test and breaks the extension at load.
This standard is where the list of allowed APIs lives. The ADR points here.

## Coding Standard

### Use only APIs both runtimes provide

Allowed: `crypto.subtle`, `crypto.getRandomValues`, `crypto.randomUUID`, `TextEncoder`, `TextDecoder`, `btoa`, `atob`,
`URL`, `Uint8Array` and the other typed arrays, `structuredClone`, and `Response` objects handed in by a caller. Not
allowed: `Buffer`, `process`, `require`, `node:` imports, `document`, `window`, and any `chrome.*` API.

**Correct usage:**

```js
// One implementation of the proof, valid in Chrome and Node: WebCrypto and TextEncoder only.
export async function sha256Hex(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}
```

**What to avoid:**

```js
import { createHash } from "node:crypto";
export const sha256Hex = (bytes) => createHash("sha256").update(bytes).digest("hex"); // breaks the extension at load
```

**Project references:**

- `extension/lib/protocol.js`, `sha256Hex`, `signRequest`, `verifyResponse`: the proofs, built on WebCrypto alone.
- `service/server.js`, `readBody`: Node-only hashing with `node:crypto` stays in `service/`, where it is allowed.

### Pass storage and the network in, never reach for them

When shared code needs storage or the network, it takes them as parameters with a small, stated shape. This holds even
for `fetch`, which both runtimes have. Taking them as parameters is what lets the tests substitute them at the Chrome
boundary. Chrome passes `chrome.storage.local` and `fetch`. Tests pass `memoryStorage` and `chromeFetch`.

**Correct usage:**

```js
// The draft logic runs in Chrome and in the Node tests because storage is passed in.
export async function loadDraft(storage) {
  return (await storage.get("draft")).draft ?? null;
}
```

**What to avoid:**

```js
export async function loadDraft() {
  return (await chrome.storage.local.get("draft")).draft ?? null; // runs only in Chrome; Node tests cannot load it
}
```

**Project references:**

- `extension/lib/draft.js`, `loadDraft`, `addComment`: take a `storage` with `get`, `set`, and `remove`.
- `extension/lib/client.js`, `pair`, `sendDraft`: take `{ storage, fetch }`.
- `extension/background.js`, `handle`: the one place that supplies the real Chrome capabilities.

## Additional Resources

### Project Documentation

- [ADR: Plain JavaScript in One Package, with One Shared Protocol Module](../adr/repo-plain-javascript-one-package.md)
- [Tests Describe One Behavior with Real Collaborators](./javascript-tests-behavior-with-real-collaborators.md)
- [Implementation plan, Stack and repository layout](../features/browser-visual-feedback/feature-implementation-plan.md#stack-and-repository-layout)

### External Resources

- [Web Crypto API (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API)
- [Node.js Web Crypto API](https://nodejs.org/api/webcrypto.html)
