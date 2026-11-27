import puppeteer from "puppeteer-core";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, realpathSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// Usage: node spike/browser-run/with-claude.mjs <path to Chrome for Testing> <repo root>
// Runs the spec success criterion: a real comment in Chrome, then `claude -p` finds and changes the button.
const [chromePath, repo] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A tiny project whose source is the fixture page.
const project = realpathSync(mkdtempSync(join(tmpdir(), "shop-frontend-")));
writeFileSync(join(project, "index.html"), readFileSync(join(repo, "test/fixtures/page/index.html")));
const config = mkdtempSync(join(tmpdir(), "feedbag-config-"));
const service = spawn("node", [join(repo, "service/cli.js"), "start"], { cwd: project, env: { ...process.env, XDG_CONFIG_HOME: config } });
let out = ""; service.stdout.on("data", (d) => (out += d));
const site = http.createServer((req, res) => { res.writeHead(200, { "Content-Type": "text/html" }); res.end(readFileSync(join(project, "index.html"))); }).listen(5173, "127.0.0.1");
const browser = await puppeteer.launch({ executablePath: chromePath, headless: "new", userDataDir: mkdtempSync(join(tmpdir(), "ce-")), enableExtensions: [join(repo, "extension")] });
try {
  await sleep(800);
  const code = out.match(/Pairing code: (\S+)/)[1];
  const page = await browser.newPage();
  await page.goto("http://localhost:5173/");
  const [ext] = (await browser.extensions()).values();
  const popupFor = async () => { await page.triggerExtensionAction(ext); const p = await (await browser.waitForTarget((t) => t.url().endsWith("/popup.html"))).asPage(); await p.waitForFunction(() => !document.body.innerText.includes("Loading")); return p; };
  let popup = await popupFor();
  await popup.type("input", code); await popup.click("button");
  await popup.waitForFunction(() => document.body.innerText.includes("Paired with"));
  await popup.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Start picking").click());
  await sleep(500); await popup.close().catch(() => {});
  const b = await page.$eval("button.btn-primary", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(b.x, b.y, { steps: 5 }); await sleep(150); await page.mouse.click(b.x, b.y);
  let f; for (let i = 0; i < 50 && !f; i++) { f = page.frames().find((fr) => fr.url().includes("/form.html")); if (!f) await sleep(100); }
  await f.waitForSelector("textarea"); await f.type("textarea", "Make this button's text larger."); await f.click("#save"); await sleep(800);
  popup = await popupFor();
  await popup.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.textContent.startsWith("Send ")).click());
  await popup.waitForFunction(() => /Sent \d+ comment/.test(document.body.innerText), { timeout: 10000 });
  console.log("sent:", (await popup.evaluate(() => document.body.innerText)).match(/Sent .*\./)[0]);
} finally {
  await browser.close(); site.close(); service.kill("SIGINT");
}

// Claude Code, headless, with only the Feedbag tools and file editing in this project.
writeFileSync(join(project, ".mcp-feedbag.json"), JSON.stringify({ mcpServers: { feedbag: { command: "node", args: [join(repo, "service/cli.js"), "mcp", project] } } }));
const before = readFileSync(join(project, "index.html"), "utf8");
const claude = spawnSync("claude", [
  "-p", "Check Feedbag for pending feedback and make the requested changes in this project, then resolve the batch.",
  "--mcp-config", join(project, ".mcp-feedbag.json"), "--strict-mcp-config",
  "--allowedTools", "mcp__feedbag__list_pending,mcp__feedbag__get_batch,mcp__feedbag__resolve_batch,Read,Edit,Glob,Grep",
  "--permission-mode", "acceptEdits", "--output-format", "text",
], { cwd: project, encoding: "utf8", timeout: 400000 });
console.log("claude exit:", claude.status);
console.log("claude said:", (claude.stdout || claude.stderr).trim().slice(-900));
const after = readFileSync(join(project, "index.html"), "utf8");
const rule = (html) => html.match(/\.btn-primary \{[^}]*\}/)?.[0];
console.log("button rule before:", rule(before));
console.log("button rule after: ", rule(after));
const batch = readdirSync(join(project, ".feedbag/batches"))[0];
console.log("resolution:", readFileSync(join(project, ".feedbag/batches", batch, "resolution.json"), "utf8").trim());
console.log("project:", project);
