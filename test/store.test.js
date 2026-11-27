import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, stat, writeFile, mkdir, symlink, access, utimes } from "node:fs/promises";
import { join } from "node:path";
import { initStore, saveDraft, listPending, getBatch, resolveBatch } from "../service/store.js";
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

describe("reading and resolving batches", () => {
  async function twoBatches() {
    const dir = await tempProject();
    await initStore(dir);
    const a = await saveDraft(dir, await cleaned(sendBody({ comments: [sendComment(), sendComment({ number: 2, url: "http://localhost:5173/cart" })] })), NOW);
    const b = await saveDraft(dir, await cleaned(sendBody({ id: "6a1d3b0f-4c9e-4d2f-8b88-3e5c7a2f9d14" })), new Date("2026-11-27T15:10:10Z"));
    return { dir, a: a.batch, b: b.batch };
  }

  it("lists pending batches oldest first with their counts", async () => {
    const { dir, a, b } = await twoBatches();
    assert.deepEqual(await listPending(dir), [
      { batch: a, comments: 2, pages: 2, received_at: "2026-11-27T14:32:05.120Z" },
      { batch: b, comments: 1, pages: 1, received_at: "2026-11-27T15:10:10.000Z" },
    ]);
  });

  it("lists nothing when the project has no feedback folder", async () => {
    assert.deepEqual(await listPending(await tempProject()), []);
  });

  it("reads a batch with absolute image paths and its status", async () => {
    const { dir, a } = await twoBatches();
    const batch = await getBatch(dir, a);
    assert.equal(batch.status, "pending");
    assert.deepEqual(batch.pages[0].comments[0].page_content.screenshot, {
      path: join(dir, ".feedbag/batches", a, "1-screenshot-r1.png"), width: 2880, height: 1800,
    });
    assert.equal(batch.resolution, undefined);
  });

  it("finds no batch for an unknown id or one that points outside the folder", async () => {
    const { dir } = await twoBatches();
    assert.equal(await getBatch(dir, "20261101-090000-aaaa"), null);
    assert.equal(await getBatch(dir, "../../.claude"), null);
    assert.deepEqual(await resolveBatch(dir, "../../.claude", "done", NOW), { error: "no_such_batch" });
  });

  it("resolves a batch once, keeps the first note, and stops listing it", async () => {
    const { dir, a, b } = await twoBatches();
    const at = new Date("2026-11-27T15:02:11.004Z");
    assert.deepEqual(await resolveBatch(dir, a, "Done: 1. Not done: 2.", at), { result: "resolved" });
    assert.deepEqual(await resolveBatch(dir, a, "Second try.", NOW), { error: "already_resolved", resolved_at: at.toISOString() });
    const batch = await getBatch(dir, a);
    assert.equal(batch.status, "resolved");
    assert.deepEqual(batch.resolution, { format: "feedbag-resolution/1", resolved_at: at.toISOString(), written_by: "agent", note: "Done: 1. Not done: 2." });
    assert.deepEqual((await listPending(dir)).map((x) => x.batch), [b]);
  });

  it("lets only one of two simultaneous resolves win", async () => {
    const { dir, a } = await twoBatches();
    const results = await Promise.all([resolveBatch(dir, a, "first", NOW), resolveBatch(dir, a, "second", NOW)]);
    assert.equal(results.filter((r) => r.result === "resolved").length, 1);
    assert.equal(results.filter((r) => r.error === "already_resolved").length, 1);
  });
});

describe("startup cleanup", () => {
  it("removes partial writes the service left behind, and nothing else", async () => {
    const dir = await tempProject();
    await initStore(dir);
    const { batch } = await saveDraft(dir, await cleaned(sendBody()), NOW);
    const root = join(dir, ".feedbag");
    const folder = join(root, "batches", batch);
    await mkdir(join(root, ".tmp", "20261127-150000-abcd"));
    await writeFile(join(root, ".tmp", "res-0123456789abcdef.json"), "{}");
    const anHourAgo = new Date(Date.now() - 3600_000);
    await utimes(join(root, ".tmp", "res-0123456789abcdef.json"), anHourAgo, anHourAgo);
    await mkdir(join(root, "batches", "20261127-150500-wxyz"));
    await writeFile(join(folder, "1-screenshot-r2.png"), "partial");
    await writeFile(join(folder, "batch.json.tmp"), "partial");
    await writeFile(join(folder, "notes.txt"), "the developer's own file");

    await initStore(dir);

    assert.deepEqual(await readdir(join(root, ".tmp")), []);
    assert.deepEqual((await readdir(join(root, "batches"))), [batch]);
    assert.deepEqual((await readdir(folder)).sort(), ["1-closeup-r1.png", "1-screenshot-r1.png", "batch.json", "notes.txt"]);
  });
});

describe("startup cleanup during a resolve", () => {
  it("leaves a resolution the agent tools are writing right now", async () => {
    const dir = await tempProject();
    await initStore(dir);
    const staging = join(dir, ".feedbag/.tmp", "res-fedcba9876543210.json");
    await writeFile(staging, "{}");
    await initStore(dir);
    await access(staging);
  });
});

describe("folder confinement", () => {
  it("refuses a feedback folder that is a symlink", async () => {
    const dir = await tempProject();
    const elsewhere = await tempProject();
    await symlink(elsewhere, join(dir, ".feedbag"));
    const result = await initStore(dir);
    assert.match(result.error, /\.feedbag is a symbolic link/);
    await assert.rejects(access(join(elsewhere, ".gitignore")));
    assert.deepEqual(await saveDraft(dir, await cleaned(sendBody()), NOW), { error: "cannot_write", reason: ".feedbag is a symbolic link" });
  });

  it("ignores a batch folder that is a symlink", async () => {
    const dir = await tempProject();
    await initStore(dir);
    const { batch } = await saveDraft(dir, await cleaned(sendBody()), NOW);
    await symlink(join(dir, ".feedbag/batches", batch), join(dir, ".feedbag/batches/20261127-160000-zzzz"));
    assert.equal(await getBatch(dir, "20261127-160000-zzzz"), null);
    assert.deepEqual(await resolveBatch(dir, "20261127-160000-zzzz", "x", NOW), { error: "no_such_batch" });
    assert.deepEqual((await listPending(dir)).map((x) => x.batch), [batch]);
  });
});
