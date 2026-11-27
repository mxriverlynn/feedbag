import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cleanPageText, pageAddress, redactHtml } from "../extension/lib/protocol.js";

describe("page text cleaning", () => {
  it("removes invisible and control characters but keeps newlines", () => {
    assert.equal(cleanPageText("Pay​now‮\u{E0041}\u0007\nok", 500), "Paynow\nok");
  });

  it("cuts text to the cap in code points and marks the cut", () => {
    assert.equal(cleanPageText("😀".repeat(5), 3), "😀😀😀…[truncated]");
    assert.equal(cleanPageText("abc", 3), "abc");
  });
});

describe("page address", () => {
  it("keeps only the scheme, host, and path", () => {
    assert.equal(pageAddress("http://admin:pw@localhost:5173/checkout?token=abc#step2"), "http://localhost:5173/checkout");
  });

  it("keeps the path of a file page instead of a null origin", () => {
    assert.equal(pageAddress("file:///Users/me/site/index.html?x=1"), "file:///Users/me/site/index.html");
  });
});

describe("html redaction", () => {
  it("redacts the value of hidden and password inputs", () => {
    assert.equal(
      redactHtml('<form><input type="hidden" name="csrf" value="9f8e7d"><input type=password value=\'s3cret\'><input type="text" value="keep"></form>'),
      '<form><input type="hidden" name="csrf" value="[redacted]"><input type=password value="[redacted]"><input type="text" value="keep"></form>',
    );
  });

  it("redacts regardless of attribute order and case", () => {
    assert.equal(redactHtml('<INPUT VALUE="x" Type="Hidden">'), '<INPUT VALUE="[redacted]" Type="Hidden">');
  });
});
