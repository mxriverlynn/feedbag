import http from "node:http";
import { HOST, EXTENSION_ID } from "../../extension/lib/protocol.js";

// A fetch that behaves like the extension's service worker: it reaches a test server and carries the Host and
// Origin headers Chrome would send to 127.0.0.1:47821.
export function chromeFetch(server) {
  return (url, init = {}) => new Promise((resolve, reject) => {
    if (!server.listening) return reject(new TypeError("fetch failed"));
    const { pathname } = new URL(url);
    const body = init.body ?? "";
    const headers = { ...init.headers, Host: HOST, Origin: `chrome-extension://${EXTENSION_ID}`, "Content-Length": Buffer.byteLength(body) };
    const req = http.request({ host: "127.0.0.1", port: server.address().port, method: init.method, path: pathname, headers }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve(new Response(res.statusCode === 404 ? null : Buffer.concat(chunks), { status: res.statusCode, headers: res.headers })));
    });
    req.on("error", () => reject(new TypeError("fetch failed")));
    req.end(body);
  });
}
