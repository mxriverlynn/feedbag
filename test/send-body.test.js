import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { validateSendBody, draftDigest, tooLargeMessage } from "../extension/lib/protocol.js";
import { sendBody, sendComment } from "./helpers/fixtures.js";

describe("send body validation", () => {
  it("accepts the pinned example", () => {
    const result = validateSendBody(sendBody());
    assert.equal(result.ok, true);
    assert.equal(result.draft.comments[0].element.selector, "#checkout-form > button.btn-primary");
  });

  it("rejects a comment with no text, naming its number", () => {
    const result = validateSendBody(sendBody({ comments: [sendComment({ number: 3, comment: "  " })] }));
    assert.deepEqual(result, { ok: false, message: "Comment 3 has no text." });
  });

  it("rejects a body that is not a feedbag-send/1 draft", () => {
    assert.equal(validateSendBody({ format: "other" }).ok, false);
    assert.equal(validateSendBody(sendBody({ id: "not-a-uuid" })).ok, false);
    assert.equal(validateSendBody(sendBody({ comments: [] })).ok, false);
  });

  it("rejects comments that are out of order or repeat a number", () => {
    const two = sendComment({ number: 2 });
    assert.equal(validateSendBody(sendBody({ comments: [two, sendComment()] })).ok, false);
    assert.equal(validateSendBody(sendBody({ comments: [sendComment(), sendComment()] })).ok, false);
    assert.equal(validateSendBody(sendBody({ comments: [sendComment(), sendComment({ number: 4 })] })).ok, true);
  });

  it("rejects an image that is not a PNG", () => {
    const result = validateSendBody(sendBody({ comments: [sendComment({ closeup_png: btoa("GIF89a") })] }));
    assert.deepEqual(result, { ok: false, message: "Comment 1 has an image that is not a PNG." });
  });

  it("cleans page content: address rule, caps, redaction, and allowed style keys", () => {
    const comment = sendComment({
      url: "http://u:p@localhost:5173/a?q=1#f",
      element: {
        ...sendComment().element,
        text: "x".repeat(600),
        html_excerpt: '<input type="hidden" value="t0k3n">',
        styles: { color: "red", "pointer-events": "none" },
      },
    });
    const { draft } = validateSendBody(sendBody({ comments: [comment] }));
    const cleaned = draft.comments[0];
    assert.equal(cleaned.url, "http://localhost:5173/a");
    assert.equal(cleaned.element.text, "x".repeat(500) + "…[truncated]");
    assert.equal(cleaned.element.html_excerpt, '<input type="hidden" value="[redacted]">');
    assert.deepEqual(cleaned.element.styles, { color: "red" });
  });
});

describe("draft digest", () => {
  it("is the sha256 of the parsed draft as JSON", async () => {
    const draft = sendBody().draft;
    const expected = "sha256:" + createHash("sha256").update(JSON.stringify(draft)).digest("hex");
    assert.equal(await draftDigest(draft), expected);
  });
});

describe("too-large message", () => {
  it("rounds the size up to whole megabytes", () => {
    assert.equal(tooLargeMessage(71 * 1048576 - 5), "This batch is 71 MB. Feedbag accepts up to 64 MB.");
  });
});
