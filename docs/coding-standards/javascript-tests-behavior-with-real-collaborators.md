---
paths:
  - "test/**/*.js"
---

# Tests Describe One Behavior with Real Collaborators

- **Status:** accepted
- **Date Created:** 2026-11-27 08:41
- **Last Updated:** 2026-11-27 09:20
- **Applies To:**
  - Any test file under `test/` that `npm test` runs with `node:test`, and the helpers in `test/helpers/` those tests use.

**Rules in this standard:**

1. [One behavior per test, named as a sentence](#one-behavior-per-test-named-as-a-sentence)
2. [Real temp folders, real sockets, real protocol](#real-temp-folders-real-sockets-real-protocol)
3. [Doubles only at the Chrome boundary](#doubles-only-at-the-chrome-boundary)
4. [Add a test for a new branch, not for symmetry](#add-a-test-for-a-new-branch-not-for-symmetry)

## Introduction

This standard covers how Feedbag's tests are written: what each test checks, what it runs against, and where test
doubles are allowed.

### Purpose

- **Primary:** prove the contracts between the three programs with the real code on both sides. A passing test must
  mean the extension, service, and agent tools agree on the real bytes, files, and replies.
- **Secondary:** a failing test names a behavior in a sentence, so the cause is clear without reading the test body.

### Scope

Test files (`test/*.test.js`) follow all four rules. Helper files (`test/helpers/*.js`) follow rules 2 and 3. They build
real inputs or stand in for Chrome, and nothing else.

## When to Apply

1. **Does the code under test cross a boundary Feedbag owns?** Examples are the proof headers, the send body, the batch
   folder, the HTTP replies, and the agent tool text.
   - If yes, test against the real implementation on both sides, using the plan's worked examples as fixtures.
2. **Does it touch something only Chrome provides**, such as `chrome.storage.local` or the headers Chrome adds to
   `fetch`?
   - If yes, use the stand-ins in `test/helpers/` (`memoryStorage`, `chromeFetch`) and replace nothing else.
   - If no, use no test double at all.

**Verification step:** run `ls test/helpers/`. Every file must be either a builder for real inputs (`fixtures.js`,
`png.js`, `tmp.js`, `client.js`, `portability.js`) or one of the two Chrome stand-ins (`storage.js`,
`chrome-fetch.js`). Then confirm no `*.test.js` file defines its own stand-in for the service, the store, or
`protocol.js`: run `grep -nE "globalThis\.chrome|= \{ *get:" test/*.test.js`, which must print nothing.

## When NOT to Apply

- **Chrome-only glue** (`background.js`, `content.js`, `form.js`, `popup.js`). It is verified by the
  [manual run-through](../features/browser-visual-feedback/manual-run-through.md), not by a Node test that mocks
  `chrome.*`. A mock of the Chrome API proves only that the mock was called.
- **Logic simple enough to read at a glance**, such as a one-line formatter only one test file uses. Its caller's
  test covers it, and a separate test adds nothing.

## Background

The project chose plain JavaScript with no type checker
([ADR: Plain JavaScript in One Package](../adr/repo-plain-javascript-one-package.md)). The contract tests are therefore
what catches drift between the programs. A double standing in for the service or the store would let both sides drift
together while every test stays green.

## Coding Standard

### One behavior per test, named as a sentence

Each `it` names one observable behavior in plain words. It arranges state, takes one action, and asserts the outcome
through the public interface. Several assertions still count as one behavior when they all check the result of that one
action. Several actions with unrelated outcomes are separate tests.

**Correct usage:**

```js
// One action (resolve twice), and every assertion checks what that action produced.
it("resolves a batch once, keeps the first note, and stops listing it", async () => {
```

**What to avoid:**

```js
it("works", async () => { /* saves, lists, resolves, and cleans up, checking each */ });
```

**Project references:**

- `test/store.test.js`, the `describe` block "re-sending a draft the service already saved": one row of the re-send
  table per test.

### Real temp folders, real sockets, real protocol

Use `tempProject` for a real folder on disk, start the real server on port `0`, and sign requests with the real
`protocol.js`. Proof tests check against an independent `node:crypto` computation, not against the code's own output.

**Correct usage:**

```js
// A known-answer check: the shared WebCrypto proof must match an independent HMAC.
const expected = createHmac("sha256", code).update(input).digest("base64url");
assert.equal(await signRequest(code, fields), `v1.${ts}.${nonce}.${expected}`);
```

**What to avoid:**

```js
assert.equal(await signRequest(code, fields), await signRequest(code, fields)); // proves nothing about the contract
```

**Project references:**

- `test/protocol.test.js`, `expectedMac`: the known-answer computation.
- `test/helpers/tmp.js`, `tempProject`; `test/helpers/client.js`, `provenRequest`: real folders and real proven
  requests.
- `test/helpers/fixtures.js`, `sendBody` and `sendComment`: the plan's pinned send body.

### Doubles only at the Chrome boundary

Replace only what Node does not have: `chrome.storage.local`, with `memoryStorage`, and Chrome's request headers, with
`chromeFetch`. A test may make those two fail on purpose, to prove a failure path. `memoryStorage` takes `failSetWhen`.
A test may also wrap the `fetch` it passes in so it drops a reply. Never replace the service, the store, or
`protocol.js`.

**Correct usage:**

```js
// The real client against the real service; only Chrome's storage and headers are stood in for.
const storage = memoryStorage();
await pair({ storage, fetch: chromeFetch(server) }, formatCode(code));
```

**What to avoid:**

```js
const fakeStore = { saveDraft: async () => ({ result: "saved" }) }; // the contract can drift and this still passes
```

**Project references:**

- `test/helpers/storage.js`, `memoryStorage`: the same `get`, `set`, and `remove` shape as `chrome.storage.local`.
- `test/helpers/chrome-fetch.js`, `chromeFetch`: sends the `Host` and `Origin` headers Chrome would send.
- `test/client.test.js`, "gives a draft refused as already resolved a fresh id": a wrapped `fetch` that drops a reply.

### Add a test for a new branch, not for symmetry

Add a test when a new branch, a new edge-case row, or a new contract field needs one. Do not add a second test with a
different input when the first already proves the behavior.

**Project references:**

- `test/geometry.test.js`: one test per distinct case (exact, fractional, clipped), not one per sample value.

## Additional Resources

### Project Documentation

- [ADR: Plain JavaScript in One Package](../adr/repo-plain-javascript-one-package.md)
- [Shared Modules in extension/lib Run Unchanged in Chrome and Node](./javascript-shared-lib-runs-in-chrome-and-node.md)
- [Manual run-through](../features/browser-visual-feedback/manual-run-through.md)
- [Implementation plan, Testing Strategy](../features/browser-visual-feedback/feature-implementation-plan.md#testing-strategy)

### External Resources

- [Node.js test runner](https://nodejs.org/api/test.html)
