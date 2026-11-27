import puppeteer from "puppeteer-core";
import http from "node:http";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Usage: node spike/browser-run/u0.mjs <path to Chrome for Testing> <repo root>
const [chromePath, repo] = process.argv.slice(2);
const results = [];

// The spike listener, inline so the driver sees what Chrome sends.
const seen = [];
const listener = http.createServer((req, res) => {
  let bytes = 0;
  req.on("data", (c) => (bytes += c.length));
  req.on("end", () => {
    seen.push({ path: req.url, origin: req.headers.origin, host: req.headers.host, bytes });
    res.writeHead(200, { "Content-Type": "application/json", "X-Feedbag-Proof": "v1.spike" });
    res.end(JSON.stringify({ origin: req.headers.origin ?? null, bytes }));
  });
}).listen(47821, "127.0.0.1");
const page = http.createServer((req, res) => { res.writeHead(200, { "Content-Type": "text/html" }); res.end("<h1>plain page</h1>"); }).listen(5173, "127.0.0.1");

async function run(extDir, label) {
  const profile = mkdtempSync(join(tmpdir(), "u0-profile-"));
  const browser = await puppeteer.launch({
    executablePath: chromePath, headless: "new", userDataDir: profile,
    args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
    enableExtensions: [extDir],
  });
  const swTarget = await browser.waitForTarget((t) => t.type() === "service_worker", { timeout: 15000 });
  const id = new URL(swTarget.url()).host;
  const worker = await swTarget.worker();
  const out = { label, version: await browser.version(), id };
  out.check1 = await worker.evaluate(async () => {
    try { const r = await fetch("http://127.0.0.1:47821/spike/hello", { method: "POST", body: "hi" }); return { status: r.status, proof: r.headers.get("X-Feedbag-Proof"), body: await r.json() }; }
    catch (e) { return { error: `${e.name}: ${e.message}` }; }
  });
  out.check5 = await worker.evaluate(async () => {
    const t0 = Date.now();
    try { const r = await fetch("http://127.0.0.1:47821/spike/big", { method: "POST", body: new Uint8Array(50 * 1024 * 1024) }); return { status: r.status, secs: (Date.now() - t0) / 1000 }; }
    catch (e) { return { error: e.message }; }
  });
  out.check7 = await worker.evaluate(async () => {
    try { await fetch("http://127.0.0.1:47822/", { method: "POST" }); return "no error"; } catch (e) { return `${e.name}: ${e.message}`; }
  });
  const tab = await browser.newPage();
  await tab.goto("http://127.0.0.1:5173/");
  out.check6 = await tab.evaluate(async () => {
    try { await fetch("http://127.0.0.1:47821/spike/hello", { method: "POST", body: "page" }); return "page fetch succeeded"; }
    catch (e) { return `blocked: ${e.message}`; }
  });
  const extPage = await browser.newPage();
  await extPage.goto(`chrome-extension://${id}/popup.html`);
  out.check6_content_script = await extPage.evaluate(async () => { try {
    const tabs = await chrome.tabs.query({});
    const t = tabs.find((x) => (x.url ?? "").startsWith("http://127.0.0.1:5173"));
    if (!t) return `no tab found among ${JSON.stringify(tabs.map((x) => x.url))}`;
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: t.id }, func: async () => {
      try { const r = await fetch("http://127.0.0.1:47821/spike/hello", { method: "POST", body: "cs" }); return `content-script fetch succeeded, status ${r.status}`; }
      catch (e) { return `blocked: ${e.message}`; }
    } });
    return result;
  } catch (e) { return `driver error: ${e.message}`; } });
  await browser.close();
  rmSync(profile, { recursive: true, force: true });
  return out;
}

const a = mkdtempSync(join(tmpdir(), "u0-ext-a-"));
const b = mkdtempSync(join(tmpdir(), "u0-ext-b-"));
cpSync(join(repo, "spike/extension"), a, { recursive: true });
cpSync(join(repo, "spike/extension"), b, { recursive: true });
try {
  results.push(await run(a, "folder A"));
} finally {
  listener.close(); page.close();
}
console.log(JSON.stringify({ results, seen: seen.map(({ path, origin, host, bytes }) => ({ path, origin, host, bytes })) }, null, 2));
