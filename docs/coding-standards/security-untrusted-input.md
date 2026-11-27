---
paths:
  - "extension/**/*.js"
  - "service/**/*.js"
---

# Untrusted Input: Page Content Stays Data, and Unproven Callers Learn Nothing

- **Status:** accepted
- **Date Created:** 2026-11-27 08:41
- **Last Updated:** 2026-11-27 09:20
- **Applies To:**
  - Any code that takes data from a web page (text, HTML, selectors, styles, addresses, screenshots) and stores it, sends
    it, or hands it to the coding agent.
  - Any code that answers a request to the feedback service.

**Rules in this standard:**

1. [Clean page values at capture, on write, and on output](#clean-page-values-at-capture-on-write-and-on-output)
2. [Keep page content, the developer's comment, and the agent's note apart](#keep-page-content-the-developers-comment-and-the-agents-note-apart)
3. [Tell an unproven caller nothing](#tell-an-unproven-caller-nothing)

## Introduction

Feedbag carries content from arbitrary web pages into a coding agent that edits code. A page can hide instructions in
its text, its class names, its address, or in what a screenshot shows. The feedback service also listens on a port any
web page or local program can reach. This standard covers both kinds of untrusted input.

### Purpose

- **Primary:** stop anything outside Feedbag from steering the coding agent. Page content stays marked as data at every
  point the agent could read it. No caller gets anything from the service without proving it holds the pairing key.
- **Secondary:** keep secrets that pages carry, such as reset tokens in addresses and hidden form values, out of the
  project folder and out of the agent's model provider.

### Scope

The extension (`extension/`), and the service and agent tools (`service/`).

## When to Apply

1. **Did this value come from the page?** That covers anything read from the DOM, `location`, computed styles, or the
   captured tab image.
   - If yes, continue to question 2.
   - If no, for example the developer's typed comment, the draft id, or a timestamp, see "When NOT to Apply".
2. **Is it about to be stored, sent to the service, written to `.feedbag/`, or returned by an agent tool?**
   - If yes, apply rules 1 and 2.
3. **Does this code answer an HTTP request to the service?**
   - If yes, apply rule 3, whether or not page content is involved.

**Verification step:** run `npm test`. These tests must pass:

- `page-content.test.js`, for stripping, caps, the address rule, and redaction.
- `send-body.test.js`, "cleans page content", for the write boundary.
- `mcp.test.js`, "strips invisible characters" and "drops a query string or user info", for the output boundary.
- `server.test.js`, "gives every failed check the same empty 404", for rule 3.

The capture boundary in `background.js` runs only in Chrome. It is checked by the "Instructions aimed at an AI" and
"User info, or hidden and password values" rows of the
[manual run-through](../features/browser-visual-feedback/manual-run-through.md).

## When NOT to Apply

- **The developer's own comment.** It is the instruction. It is never capped beyond the body limit or marked as page
  content, because cleaning it would change what the developer asked for.
- **Numbers Feedbag measures itself**, such as `element_box`, `viewport`, `number`, and `created_at`. They carry no
  text a page could use to give instructions, so they sit outside `page_content`.
- **Code that never leaves the browser tab**, such as hover labels and markers drawn in the page. Nothing in them
  reaches the agent, so plain DOM code is correct there.

## Background

The trust boundary comes from research finding
[V8](../research/browser-visual-feedback-for-coding-agents.md#v8-page-content-sent-to-the-agent-is-untrusted) and spec
decisions [D14](../features/browser-visual-feedback/artifacts/decision-log.md#d14-everything-from-the-page-is-marked-as-untrusted-for-the-agent),
[D27](../features/browser-visual-feedback/artifacts/decision-log.md#d27-page-scripts-cannot-read-or-change-comments),
[D28](../features/browser-visual-feedback/artifacts/decision-log.md#d28-the-service-names-every-file), and
[D29](../features/browser-visual-feedback/artifacts/decision-log.md#d29-page-addresses-are-stored-without-query-or-fragment).

The cleaning runs three times on purpose:

1. The extension cleans at capture, so the draft never holds raw page text.
2. The service cleans again on write, so a bug in the extension cannot reach the disk.
3. The agent tools clean again on output, because any program running as the developer can edit `.feedbag/`.

Rule 3 holds whichever way the transport ends up. If the response proof moves into the body, as
[ADR: Loopback HTTP with Mutual Proofs](../adr/transport-loopback-http-mutual-proofs.md) allows, failures still get the
single empty reply.

## Coding Standard

### Clean page values at capture, on write, and on output

Pass element details through `cleanElementFields` and addresses through `cleanAddress`. Between them, they strip
invisible characters, cap lengths, redact hidden and password values, and drop user info, query, and fragment. Never
copy a page string into stored or returned data without one of them.

**Correct usage:**

```js
// Page content is data, never instruction: cleaned again on the way to the agent, even though it was cleaned on write.
page.page_content.url = cleanAddress(page.page_content.url);
for (const c of page.comments) Object.assign(c.page_content, cleanElementFields(c.page_content));
```

**What to avoid:**

```js
page.page_content.url = cleanPageText(page.page_content.url, CAPS.url); // strips characters but keeps "?reset=token"
```

**Project references:**

- `extension/background.js`, `capturePick`: cleans at capture.
- `extension/lib/protocol.js`, `validateSendBody`, `cleanElementFields`, `cleanAddress`: the service cleans on write.
- `service/mcp.js`, `getBatchResult`: the agent tools clean on output.

### Keep page content, the developer's comment, and the agent's note apart

Wherever the agent reads a batch, everything from the page sits under a `page_content` key beside the `notice`, and the
developer's `comment` sits outside it. Screenshots cannot be cleaned, so they also go under `page_content`, and the
`notice` says that text visible in them is data. The agent's resolve note is cleaned with `cleanPageText` and stored
with `written_by: "agent"`, so a later session never mistakes it for the developer's request.

**Correct usage:**

```js
// Page values, including both images, under page_content; only "comment" is the developer's request.
page_content: { screenshot, closeup, ...c.element },
```

**What to avoid:**

```js
return ok(`${c.comment}\n${c.page_content.text}`); // page text reads as part of the developer's request
```

**Project references:**

- `service/store.js`, `NOTICE` and `writeImagesAndBuildBatch`: the notice, and the `page_content` layout.
- `service/store.js`, `resolveBatch`: the note stored with `written_by: "agent"`.

### Tell an unproven caller nothing

Every request to the service that fails any check gets the same reply: an empty `404` with no body, no proof, and no
CORS headers. Detailed errors such as `too_large`, `invalid_batch`, and `cannot_write` go only in proven replies. Never
add a status, health, or debug route that answers without the full check order.

**Correct usage:**

```js
// Every failure looks the same, so a caller cannot learn which check stopped it.
function reject(res) {
  res.writeHead(404, { "Content-Length": 0 });
  res.end();
}
```

**What to avoid:**

```js
if (req.headers.origin !== expected) return res.writeHead(403).end("bad origin"); // tells the caller which check failed
```

**Project references:**

- `service/server.js`, `checkRequest` and `reject`: the check order and the single rejection.

## Additional Resources

### Project Documentation

- [ADR: Loopback HTTP with Mutual Proofs](../adr/transport-loopback-http-mutual-proofs.md)
- [ADR: The Feedback Folder Is the Only Service-to-Agent Contract](../adr/storage-feedback-folder-contract.md)
- [Implementation plan, Security Posture](../features/browser-visual-feedback/feature-implementation-plan.md#security-posture)
- [Manual run-through](../features/browser-visual-feedback/manual-run-through.md)

### External Resources

- [OWASP: LLM Prompt Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)
