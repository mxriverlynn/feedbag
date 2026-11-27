// Throwaway U0 listener on 127.0.0.1:47821. Logs what Chrome sends and echoes the Origin back.
import http from "node:http";

http.createServer((req, res) => {
  let bytes = 0;
  req.on("data", (chunk) => { bytes += chunk.length; });
  req.on("end", () => {
    console.log(`${req.method} ${req.url} Host=${req.headers.host} Origin=${req.headers.origin} bytes=${bytes}`);
    res.writeHead(200, { "Content-Type": "application/json", "X-Feedbag-Proof": "v1.spike" });
    res.end(JSON.stringify({ origin: req.headers.origin ?? null, bytes }));
  });
}).listen(47821, "127.0.0.1", () => console.log("U0 spike listening on 127.0.0.1:47821"));
