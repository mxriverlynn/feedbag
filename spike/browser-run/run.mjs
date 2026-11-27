// One-off end-to-end run of the real Feedbag extension, service, and agent tools in Chrome for Testing.
import puppeteer from "puppeteer-core";
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "../../node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js";
import { StdioClientTransport } from "../../node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js";

// Usage: node spike/browser-run/run.mjs <path to Chrome for Testing> <repo root>
const [chromePath, repo] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (k, v) => console.log(`${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`);
// The regression rows are assertions: each prints PASS or FAIL, and any FAIL makes the run exit nonzero.
const failures = [];
const check = (name, ok, detail) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
  if (!ok) failures.push(name);
};
const pink = ([r, g, b]) => r > 200 && g < 40 && b > 90 && b < 160;

const project = realpathSync(mkdtempSync(join(tmpdir(), "shop-frontend-")));
const config = mkdtempSync(join(tmpdir(), "feedbag-config-"));
const service = spawn("node", [join(repo, "service/cli.js"), "start"], { cwd: project, env: { ...process.env, XDG_CONFIG_HOME: config } });
let serviceOut = "";
service.stdout.on("data", (d) => (serviceOut += d));
service.stderr.on("data", (d) => (serviceOut += d));

const fixture = readFileSync(join(repo, "test/fixtures/page/index.html"));
const site = http.createServer((req, res) => { res.writeHead(200, { "Content-Type": "text/html" }); res.end(fixture); }).listen(5173, "127.0.0.1");

const browser = await puppeteer.launch({
  executablePath: chromePath, headless: process.env.HEADED ? false : "new", userDataDir: mkdtempSync(join(tmpdir(), "e2e-profile-")),
  enableExtensions: [join(repo, "extension")],
  // A visible window the OS thinks is covered stops running animation frames, which a person's front window never does.
  args: ["--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"], defaultViewport: { width: 1280, height: 800, deviceScaleFactor: 2 },
});

// In a visible run, the window must really be in front: macOS stops animation frames in a window it considers hidden.
if (process.env.HEADED) spawn("osascript", ["-e", 'tell application "Google Chrome for Testing" to activate']);

async function openPopup(page) {
  const [ext] = (await browser.extensions()).values();
  await page.triggerExtensionAction(ext);
  const target = await browser.waitForTarget((t) => t.url().endsWith("/popup.html"), { timeout: 5000 });
  const popup = await target.asPage();
  await popup.waitForFunction(() => !document.getElementById("app").textContent.includes("Loading"));
  return popup;
}
const popupText = (popup) => popup.evaluate(() => document.getElementById("app").innerText);

try {
  await sleep(800);
  const code = serviceOut.match(/Pairing code: (\S+)/)?.[1];
  log("service startup", serviceOut.split("\n")[0]);
  log("pairing code printed", Boolean(code));

  const page = await browser.newPage();
  await page.goto("http://localhost:5173/checkout?token=abc#step2");
  page.on("dialog", async (d) => { log("page dialog (should never appear)", d.message()); await d.dismiss(); });

  // Pair through the popup.
  let popup = await openPopup(page);
  await popup.type("input", code);
  await popup.click("button");
  await popup.waitForFunction(() => document.body.innerText.includes("Paired with"), { timeout: 5000 });
  log("after pairing", (await popupText(popup)).split("\n").slice(0, 3).join(" | "));

  // Start picking from the popup, then pick the Place order button with real mouse input.
  await popup.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Start picking").click());
  await sleep(500);
  await popup.close().catch(() => {});
  await page.bringToFront();
  const box = await page.$eval("button.btn-primary", (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await sleep(150);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  log("page URL after clicking Place order", page.url());

  // Type into the framed comment form and save.
  const formFrame = await (async () => {
    for (let i = 0; i < 50; i++) {
      const f = page.frames().find((fr) => fr.url().includes("/form.html"));
      if (f) return f;
      await sleep(100);
    }
    return null;
  })();
  check("a click on an element opens the comment form", Boolean(formFrame));
  await formFrame.waitForSelector("textarea");
  await formFrame.type("textarea", "Make this button's text larger.");
  await formFrame.click("#save");
  await sleep(800);
  log("form closed after save", !page.frames().some((fr) => fr.url().includes("/form.html")));

  // A link must not navigate when picked; an empty comment cannot be saved.
  const link = await page.$eval("#away-link", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(link.x, link.y); await sleep(150); await page.mouse.click(link.x, link.y);
  const linkFrame = await (async () => { for (let i = 0; i < 50; i++) { const f = page.frames().find((fr) => fr.url().includes("/form.html")); if (f) return f; await sleep(100); } return null; })();
  log("page URL after picking the link", page.url());
  await linkFrame.waitForSelector("textarea");
  await linkFrame.click("#save");
  log("empty comment message", await linkFrame.$eval("#error", (e) => e.textContent));
  // Reload the page while the form holds text: the comment must be kept.
  await linkFrame.type("textarea", "Typed before a reload.");
  await sleep(300);
  await page.reload();
  await sleep(800);

  // Pick the hidden-field form container too, to check redaction. Picking must be restarted after a reload.
  popup = await openPopup(page);
  log("popup after reload", (await popupText(popup)).split("\n").filter((l) => /Typed before|Start picking|Stop picking/.test(l)).join(" | "));
  await popup.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Start picking").click());
  await sleep(500);
  await popup.close().catch(() => {});
  const formBox = await page.$eval("#checkout-form", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + 5, y: r.y + 5 }; });
  await page.mouse.move(formBox.x, formBox.y);
  await sleep(150);
  await page.mouse.click(formBox.x, formBox.y);
  const frame2 = await (async () => { for (let i = 0; i < 50; i++) { const f = page.frames().find((fr) => fr.url().includes("/form.html")); if (f) return f; await sleep(100); } return null; })();
  await frame2.waitForSelector("textarea");
  await frame2.type("textarea", "Tighten the spacing in this form.");
  await frame2.click("#save");
  await sleep(800);

  // More picks: an invisible layer (press Down), the embedded frame, a hover-only menu item, and a tall element.
  async function pickAt(x, y, text, keys = []) {
    await page.bringToFront(); await sleep(1200); await page.mouse.move(x, y, { steps: 12 }); await sleep(150);
    for (const k of keys) { await page.keyboard.press(k); await sleep(80); }
    await page.mouse.click(x, y);
    let f = null;
    for (let i = 0; i < 50 && !f; i++) { f = page.frames().find((fr) => fr.url().includes("/form.html")); if (!f) await sleep(100); }
    if (!f) { log("no form opened for", text); return; } await f.waitForSelector("textarea"); await f.type("textarea", text); await f.click("#save"); await sleep(1500);
  }
  const shield = await page.$eval(".overlay-wrap", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + 10, y: r.y + r.height / 2 }; });
  await pickAt(shield.x, shield.y, "Under the layer.", ["ArrowDown"]);
  const frameBox = await page.$eval("iframe", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + 20, y: r.y + 20 }; });
  await pickAt(frameBox.x, frameBox.y, "The embedded frame.");
  const menu = await page.$eval(".menu", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + 5, y: r.y + 5 }; });
  await page.mouse.move(menu.x, menu.y); await sleep(150);
  const item = await page.$eval(".menu li:last-child", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + 5, y: r.y + r.height / 2, visible: r.height > 0 }; });
  await pickAt(item.x, item.y, "The sign out item.");
  await page.evaluate(() => window.scrollTo(0, document.querySelector(".tall").offsetTop - 100));
  await sleep(200);
  await pickAt(300, 400, "The tall block.");

  // A page script faking a click must not make a pick.
  await page.evaluate(() => document.querySelector("h1").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
  await sleep(1000);
  log("form opened by a synthetic click (expect false)", page.frames().some((fr) => fr.url().includes("/form.html")));

  // Page zoom changes the page's pixel density; check 0.5 (50%) and 1.75 (175%) map the outline one to one.
  const zoomBoxes = {};
  for (const scale of [0.5, 1.75]) {
    await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: scale });
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(300);
    const r = await page.$eval("button.btn-primary", (el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width }; });
    zoomBoxes[scale] = r;
    await pickAt(r.x + 10, r.y + 10, `Button at density ${scale}.`);
  }

  // A double-click on one element.
  const [extForCount] = (await browser.extensions()).values();
  const storagePage = await browser.newPage();
  await storagePage.goto(`chrome-extension://${extForCount.id}/form.html#count`);
  const draftCount = () => storagePage.evaluate(async () => (await chrome.storage.local.get("draft")).draft?.comments.length ?? 0);
  await page.bringToFront();
  const draftBefore = await draftCount();
  const h1 = await page.$eval("h1", (el) => { const b = el.getBoundingClientRect(); return { x: b.x + 5, y: b.y + 5 }; });
  await page.mouse.move(h1.x, h1.y, { steps: 3 });
  // A double-click must make one pick, not two forms.
  for (let i = 0; i < 4; i++) { await page.mouse.click(h1.x, h1.y); await sleep(30); }
  await sleep(1500);
  const formsFromRapidClicks = page.frames().filter((fr) => fr.url().includes("/form.html")).length;
  for (const fr of page.frames().filter((x) => x.url().includes("/form.html"))) { await fr.click("#cancel").catch(() => {}); }
  await sleep(500);
  check("a double-clicked element opens one form", formsFromRapidClicks === 1, formsFromRapidClicks);
  // A capture Chrome refuses: another tab is in front, on a host Feedbag has no permission for, so Chrome rejects
  // capturing it. The pick for the tab behind it must show the failure and start no comment.
  const other = await browser.newPage();
  await other.goto("http://localhost:5173/other");
  await other.bringToFront();
  await sleep(300);
  await page.mouse.click(h1.x, h1.y);
  await sleep(2500);
  const formAfterFailure = page.frames().some((fr) => fr.url().includes("/form.html"));
  await other.close();
  await page.bringToFront();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  const draftAfterRefusal = await draftCount();
  check("a refused capture opens no form and leaves the draft unchanged", !formAfterFailure && draftAfterRefusal === draftBefore, { formOpened: formAfterFailure, draftBefore, draftAfterRefusal });
  const draftAfter = await draftCount();
  await storagePage.close();
  await page.bringToFront();
  log("draft unchanged by the double-click (cancelled)", { draftBefore, draftAfter });
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 2 });

  // Send from the popup.
  popup = await openPopup(page);
  const before = await popupText(popup);
  log("popup before send", before.split("\n").filter((l) => /Serving|Send|^\d$|http/.test(l)).join(" | "));
  await popup.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.startsWith("Send ")); b.click(); b.click(); });
  await popup.waitForFunction(() => /Sent \d+ comment/.test(document.body.innerText) || document.querySelector(".error"), { timeout: 10000 });
  log("popup after send", (await popupText(popup)).split("\n").slice(0, 3).join(" | "));

  // Inspect what landed on disk.
  const batches = readdirSync(join(project, ".feedbag/batches"));
  check("a double-clicked Send saves one batch", batches.length === 1, batches);
  const folder = join(project, ".feedbag/batches", batches[0]);
  const batch = JSON.parse(readFileSync(join(folder, "batch.json"), "utf8"));
  log("files", readdirSync(folder).sort());
  log("page address stored", batch.pages.map((p) => p.page_content.url));
  const first = batch.pages[0].comments[0];
  log("comment 1", { comment: first.comment, selector: first.page_content.selector, box: first.element_box, expected_box_x2: { x: Math.round(box.x * 2), y: Math.round(box.y * 2) }, screenshot: first.page_content.screenshot, closeup: first.page_content.closeup });
  const second = batch.pages[0].comments[2];
  log("comment 3 html redaction", (second.page_content.html_excerpt.match(/value="[^"]*"/g) ?? []).join(" "));
  const all = batch.pages.flatMap((p) => p.comments);
  const by = (t) => all.find((c) => c.comment === t);
  log("invisible layer pick (expect span text)", { tag: by("Under the layer.").page_content.tag, text: by("Under the layer.").page_content.text });
  check("an embedded frame is picked as a whole", by("The embedded frame.")?.page_content.embedded_frame === true, by("The embedded frame.")?.page_content.tag);
  log("hover menu pick", { tag: by("The sign out item.").page_content.tag, text: by("The sign out item.").page_content.text });
  log("tall block pick", { extends_past_window: by("The tall block.").extends_past_window, box: by("The tall block.").element_box });
  for (const scale of [0.5, 1.75]) {
    const c = by(`Button at density ${scale}.`);
    const imageScale = c.page_content.screenshot.width / c.viewport.width;
    const shotB64 = readFileSync(join(folder, c.page_content.screenshot.file)).toString("base64");
    const probePage = await browser.newPage();
    const edge = await probePage.evaluate(async (b64, b) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const cv = new OffscreenCanvas(img.width, img.height); const cx = cv.getContext("2d"); cx.drawImage(img, 0, 0);
      return Array.from(cx.getImageData(b.x - 1, b.y + Math.floor(b.height / 2), 1, 1).data.slice(0, 3));
    }, shotB64, c.element_box);
    await probePage.close();
    check(`the outline lands on the element at page density ${scale}`, c.element_box.x === Math.round(zoomBoxes[scale].x * imageScale) && pink(edge), { image_scale: imageScale, outline_pixel: edge });
  }

  // Is the outline drawn on the button? Sample the pixel just left of the element box.
  const shot = readFileSync(join(folder, "1-screenshot-r1.png")).toString("base64");
  const probe = await browser.newPage();
  const px = await probe.evaluate(async (b64, b) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = new OffscreenCanvas(img.width, img.height); const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0);
    const at = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3));
    return { leftEdge: at(b.x - 1, b.y + Math.floor(b.height / 2)), inside: at(b.x + 4, b.y + Math.floor(b.height / 2)) };
  }, shot, first.element_box);
  await probe.close();
  check("the outline lands on the element at the default density", pink(px.leftEdge), px.leftEdge);
  log("pixel inside the box (expect the button's blue, ~[36,86,211])", px.inside);

  // The agent side, through the real feedbag mcp command.
  const agent = new Client({ name: "e2e", version: "1" });
  await agent.connect(new StdioClientTransport({ command: "node", args: [join(repo, "service/cli.js"), "mcp", project] }));
  log("list_pending", (await agent.callTool({ name: "list_pending", arguments: {} })).content[0].text);
  const got = (await agent.callTool({ name: "get_batch", arguments: { batch: batches[0] } })).content[0].text;
  const parsed = JSON.parse(got.split("\n").slice(2).join("\n"));
  log("get_batch screenshot path exists", readdirSync(folder).includes(parsed.pages[0].comments[0].page_content.screenshot.path.split("/").at(-1)));
  log("resolve_batch", (await agent.callTool({ name: "resolve_batch", arguments: { batch: batches[0], note: "Done: 1, 2." } })).content[0].text);
  log("list_pending after resolve", (await agent.callTool({ name: "list_pending", arguments: {} })).content[0].text);
  await agent.close();

  // A replaced pairing code: the popup must say Not paired.
  spawn("node", [join(repo, "service/cli.js"), "new-code"], { env: { ...process.env, XDG_CONFIG_HOME: config } });
  await sleep(800);
  popup = await openPopup(page);
  const afterNewCode = await popupText(popup);
  check('a replaced code shows "Not paired"', afterNewCode.startsWith("Not paired.") && !afterNewCode.includes("null"), afterNewCode.split("\n")[0]);
  await popup.close().catch(() => {});

  // A Chrome internal page.
  const internal = await browser.newPage();
  await internal.goto("chrome://version");
  const [extForInternal] = (await browser.extensions()).values();
  await internal.triggerExtensionAction(extForInternal);
  const internalPopup = await (await browser.waitForTarget((t) => t.url().endsWith("/popup.html"))).asPage();
  await internalPopup.waitForFunction(() => [...document.querySelectorAll("button")].some((x) => x.textContent === "Start picking"));
  await internalPopup.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.textContent === "Start picking").click());
  await internalPopup.waitForFunction(() => document.body.innerText.includes("can't run"), { timeout: 5000 }).catch(() => {});
  log("popup on a Chrome page", (await internalPopup.evaluate(() => document.body.innerText)).split("\n").find((l) => l.includes("can't run")) ?? "no message");
  await internalPopup.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.textContent === "Dismiss")?.click());
  await internalPopup.close().catch(() => {});
  await internal.close();

  // No service running.
  service.kill("SIGINT");
  await sleep(500);
  popup = await openPopup(page);
  const noService = await popupText(popup);
  check('no service shows "No Feedbag service running"', noService.startsWith("No Feedbag service running.") && !noService.includes("null"), noService.split("\n")[0]);
} catch (e) {
  failures.push("the run crashed");
  log("E2E ERROR", e.stack);
  log("service output", serviceOut);
} finally {
  await browser.close();
  site.close();
  service.kill("SIGINT");
  console.log("project:", project);
  if (failures.length) console.log(`\n${failures.length} check(s) failed: ${failures.join("; ")}`);
  process.exitCode = failures.length ? 1 : 0;
}
