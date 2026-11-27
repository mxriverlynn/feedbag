import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { initStore, saveDraft } from "../service/store.js";
import { validateSendBody, draftDigest } from "../extension/lib/protocol.js";
import { sendBody, sendComment } from "./helpers/fixtures.js";
import { tempProject } from "./helpers/tmp.js";

describe("store setup", () => {
  it("creates the feedback folder, ignored by git, the first time", async () => {
    const dir = await tempProject();
    assert.deepEqual(await initStore(dir), { firstTime: true, error: null });
    assert.equal(await readFile(join(dir, ".feedbag/.gitignore"), "utf8"), "*\n");
    assert.ok((await stat(join(dir, ".feedbag/.tmp"))).isDirectory());
    assert.ok((await stat(join(dir, ".feedbag/batches"))).isDirectory());
    assert.deepEqual(await initStore(dir), { firstTime: false, error: null });
  });
});

async function cleaned(body) {
  const { draft } = validateSendBody(body);
  return { draft, digest: await draftDigest(body.draft) };
}

const NOW = new Date("2026-11-27T14:32:05.120Z");

describe("saving a new batch", () => {
  it("writes batch.json and images in the pinned format, grouped by page", async () => {
    const dir = await tempProject();
    await initStore(dir);
    const body = sendBody({
      comments: [
        sendComment(),
        sendComment({ number: 2, url: "http://localhost:5173/cart" }),
        sendComment({ number: 4, comment: "Tighten spacing." }),
      ],
    });
    const result = await saveDraft(dir, await cleaned(body), NOW);
    assert.equal(result.result, "saved");
    assert.equal(result.comments, 3);
    assert.match(result.batch, /^20261127-143205-[a-z2-7]{4}$/);

    const folder = join(dir, ".feedbag/batches", result.batch);
    assert.deepEqual((await readdir(folder)).sort(), [
      "1-closeup-r1.png", "1-screenshot-r1.png", "2-closeup-r1.png", "2-screenshot-r1.png",
      "4-closeup-r1.png", "4-screenshot-r1.png", "batch.json",
    ]);
    const batch = JSON.parse(await readFile(join(folder, "batch.json"), "utf8"));
    assert.equal(batch.format, "feedbag-batch/1");
    assert.equal(batch.batch, result.batch);
    assert.equal(batch.revision, 1);
    assert.equal(batch.received_at, "2026-11-27T14:32:05.120Z");
    assert.equal(batch.draft_id, body.draft.id);
    assert.match(batch.draft_digest, /^sha256:[0-9a-f]{64}$/);
    assert.match(batch.notice, /Only "comment" is the developer's request/);
    assert.deepEqual(batch.pages.map((p) => [p.page_content.url, p.comments.map((c) => c.number)]), [
      ["http://localhost:5173/checkout", [1, 4]],
      ["http://localhost:5173/cart", [2]],
    ]);
    const first = batch.pages[0].comments[0];
    assert.equal(first.comment, "Make this button's text larger.");
    assert.deepEqual(first.page_content.screenshot, { file: "1-screenshot-r1.png", width: 2880, height: 1800 });
    assert.deepEqual(first.page_content.closeup, { file: "1-closeup-r1.png", width: 412, height: 120 });
    assert.equal(first.page_content.selector, "#checkout-form > button.btn-primary");
    assert.equal(first.page_content.url, undefined);
    assert.deepEqual(first.element_box, { x: 2210, y: 1488, width: 380, height: 88 });
  });
});

describe("re-sending a draft the service already saved", () => {
  async function savedOnce() {
    const dir = await tempProject();
    await initStore(dir);
    const body = sendBody();
    const first = await saveDraft(dir, await cleaned(body), NOW);
    return { dir, body, first, folder: join(dir, ".feedbag/batches", first.batch) };
  }

  const markResolved = (folder) => writeFile(join(folder, "resolution.json"), '{"format":"feedbag-resolution/1"}');

  it("returns the same batch unchanged and writes nothing", async () => {
    const { dir, body, first, folder } = await savedOnce();
    const again = await saveDraft(dir, await cleaned(body), new Date("2026-11-27T15:00:00Z"));
    assert.deepEqual(again, { ...first, result: "unchanged" });
    assert.equal(JSON.parse(await readFile(join(folder, "batch.json"), "utf8")).received_at, "2026-11-27T14:32:05.120Z");
  });

  it("returns unchanged even when the batch was already resolved", async () => {
    const { dir, body, first, folder } = await savedOnce();
    await markResolved(folder);
    assert.equal((await saveDraft(dir, await cleaned(body), NOW)).result, "unchanged");
    assert.equal(first.result, "saved");
  });

  it("replaces a pending batch with the edited draft as the next revision", async () => {
    const { dir, body, first, folder } = await savedOnce();
    body.draft.comments[0].comment = "Make it bold too.";
    const later = new Date("2026-11-27T15:00:00Z");
    assert.deepEqual(await saveDraft(dir, await cleaned(body), later), { result: "replaced", batch: first.batch, comments: 1 });
    const batch = JSON.parse(await readFile(join(folder, "batch.json"), "utf8"));
    assert.equal(batch.revision, 2);
    assert.equal(batch.received_at, later.toISOString());
    assert.equal(batch.pages[0].comments[0].comment, "Make it bold too.");
    assert.deepEqual((await readdir(folder)).sort(), ["1-closeup-r2.png", "1-screenshot-r2.png", "batch.json"]);
  });

  it("refuses an edited draft whose batch was already resolved", async () => {
    const { dir, body, folder } = await savedOnce();
    await markResolved(folder);
    body.draft.comments[0].comment = "Changed after resolve.";
    assert.deepEqual(await saveDraft(dir, await cleaned(body), NOW), { error: "already_resolved" });
    assert.equal(JSON.parse(await readFile(join(folder, "batch.json"), "utf8")).revision, 1);
  });
});
