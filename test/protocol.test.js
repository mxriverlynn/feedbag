import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { normalizeCode, generateCode, formatCode, signRequest, verifyRequest, sha256Hex, signResponse, verifyResponse, newNonce } from "../extension/lib/protocol.js";

describe("pairing code", () => {
  it("normalizes a typed code to its 20-character key form", () => {
    assert.equal(normalizeCode(" k7q2m-9xh4t-rw3pz-b8n6c "), "K7Q2M9XH4TRW3PZB8N6C");
  });

  it("reads I and L as 1 and O as 0", () => {
    assert.equal(normalizeCode("K7Q2M-9XH4T-RW3PZ-B8OIL"), "K7Q2M9XH4TRW3PZB8011");
  });

  it("rejects input that is not 20 code characters", () => {
    assert.equal(normalizeCode("K7Q2M-9XH4T"), null);
    assert.equal(normalizeCode("K7Q2M-9XH4T-RW3PZ-B8N6U"), null);
  });

  it("generates a random 20-character code that normalizes to itself", () => {
    const a = generateCode();
    assert.match(a, /^[0-9A-HJKMNP-TV-Z]{20}$/);
    assert.equal(normalizeCode(a), a);
    assert.notEqual(generateCode(), a);
  });

  it("displays a code as four groups of five", () => {
    assert.equal(formatCode("K7Q2M9XH4TRW3PZB8N6C"), "K7Q2M-9XH4T-RW3PZ-B8N6C");
  });
});

describe("request proof", () => {
  const code = "K7Q2M9XH4TRW3PZB8N6C";
  const ts = 1795780800000;
  const nonce = "obLD1OX2BxgpOktcbX6PkA";
  const body = new TextEncoder().encode('{"x":1}');

  function expectedMac(path, bodyBytes) {
    const bodyHash = createHash("sha256").update(bodyBytes).digest("hex");
    const input = `feedbag-v1\nreq\nPOST\n${path}\n${ts}\n${nonce}\n${bodyHash}`;
    return createHmac("sha256", code).update(input).digest("base64url");
  }

  it("signs a request header that matches an independent HMAC computation", async () => {
    const header = await signRequest(code, { method: "POST", path: "/v1/batches", bodyHash: await sha256Hex(body), ts, nonce });
    assert.equal(header, `v1.${ts}.${nonce}.${expectedMac("/v1/batches", body)}`);
  });

  it("verifies its own header and returns the timestamp and nonce", async () => {
    const bodyHash = await sha256Hex(body);
    const header = await signRequest(code, { method: "POST", path: "/v1/batches", bodyHash, ts, nonce });
    assert.deepEqual(await verifyRequest(code, header, { method: "POST", path: "/v1/batches", bodyHash }), { ts, nonce });
  });

  it("rejects a header signed for another path, body, or key", async () => {
    const bodyHash = await sha256Hex(body);
    const header = await signRequest(code, { method: "POST", path: "/v1/batches", bodyHash, ts, nonce });
    assert.equal(await verifyRequest(code, header, { method: "POST", path: "/v1/project", bodyHash }), null);
    assert.equal(await verifyRequest(code, header, { method: "POST", path: "/v1/batches", bodyHash: await sha256Hex(new Uint8Array()) }), null);
    assert.equal(await verifyRequest("AAAAAAAAAAAAAAAAAAAA", header, { method: "POST", path: "/v1/batches", bodyHash }), null);
  });

  it("rejects a header that does not match the grammar", async () => {
    const bodyHash = await sha256Hex(body);
    assert.equal(await verifyRequest(code, "v1.123.abc.def", { method: "POST", path: "/v1/batches", bodyHash }), null);
    assert.equal(await verifyRequest(code, undefined, { method: "POST", path: "/v1/batches", bodyHash }), null);
  });
});

describe("response proof", () => {
  const code = "K7Q2M9XH4TRW3PZB8N6C";
  const nonce = "obLD1OX2BxgpOktcbX6PkA";

  it("signs a response proof that matches an independent HMAC computation", async () => {
    const body = new TextEncoder().encode('{"project":"shop-frontend"}');
    const bodyHash = createHash("sha256").update(body).digest("hex");
    const mac = createHmac("sha256", code).update(`feedbag-v1\nres\n${nonce}\n200\n${bodyHash}`).digest("base64url");
    assert.equal(await signResponse(code, { nonce, status: 200, bodyHash }), `v1.${mac}`);
  });

  it("verifies only the exact nonce, status, and body it was signed for", async () => {
    const bodyHash = await sha256Hex(new TextEncoder().encode("{}"));
    const proof = await signResponse(code, { nonce, status: 200, bodyHash });
    assert.equal(await verifyResponse(code, proof, { nonce, status: 200, bodyHash }), true);
    assert.equal(await verifyResponse(code, proof, { nonce: "AAAAAAAAAAAAAAAAAAAAAA", status: 200, bodyHash }), false);
    assert.equal(await verifyResponse(code, proof, { nonce, status: 409, bodyHash }), false);
    assert.equal(await verifyResponse(code, proof, { nonce, status: 200, bodyHash: await sha256Hex(new Uint8Array()) }), false);
    assert.equal(await verifyResponse(code, null, { nonce, status: 200, bodyHash }), false);
  });

  it("makes a fresh 22-character nonce each time", () => {
    const a = newNonce();
    assert.match(a, /^[A-Za-z0-9_-]{22}$/);
    assert.notEqual(newNonce(), a);
  });
});
