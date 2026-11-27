import http from "node:http";
import { signRequest, sha256Hex, newNonce, HOST, EXTENSION_ID } from "../../extension/lib/protocol.js";

// Sends one request to a test server and returns its raw status, headers, and body bytes.
export function rawRequest(server, { method = "POST", path, headers = {}, body = new Uint8Array() }) {
  const { port } = server.address();
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method, path, headers: { "Content-Length": body.length, ...headers } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.end(body);
  });
}

// Sends a request proven with the pairing code, the way the extension does.
export async function provenRequest(server, { code, path, body = new Uint8Array(), ts = Date.now(), nonce = newNonce(), headers = {} }) {
  const auth = await signRequest(code, { method: "POST", path, bodyHash: await sha256Hex(body), ts, nonce });
  const res = await rawRequest(server, {
    path,
    body,
    headers: { Host: HOST, Origin: `chrome-extension://${EXTENSION_ID}`, "X-Feedbag-Auth": auth, ...headers },
  });
  return { ...res, nonce };
}
