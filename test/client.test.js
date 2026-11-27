import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { join, basename } from "node:path";
import { readdir } from "node:fs/promises";
import { createFeedbagServer } from "../service/server.js";
import { loadPairing, replaceCode } from "../service/settings.js";
import { initStore, resolveBatch } from "../service/store.js";
import { formatCode } from "../extension/lib/protocol.js";
import { addComment, loadDraft, editComment } from "../extension/lib/draft.js";
import { pair, projectStatus, sendDraft, MESSAGES } from "../extension/lib/client.js";
import { sendComment } from "./helpers/fixtures.js";
import { memoryStorage } from "./helpers/storage.js";
import { tempProject } from "./helpers/tmp.js";
import { chromeFetch } from "./helpers/chrome-fetch.js";

async function service() {
  const projectDir = await tempProject();
  const configDir = join(await tempProject(), "feedbag");
  await initStore(projectDir);
  const { code } = await loadPairing(configDir);
  const server = createFeedbagServer({ projectDir, configDir });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, projectDir, configDir, code, project: basename(projectDir), fetch: chromeFetch(server) };
}

async function pairedExtension(svc) {
  const storage = memoryStorage();
  await pair({ storage, fetch: svc.fetch }, formatCode(svc.code));
  return storage;
}

async function addOne(storage, text = "Bigger text.") {
  const { number, comment, ...rest } = sendComment();
  await addComment(storage, { ...rest, comment: text });
}

describe("pairing the extension", () => {
  let svc;
  before(async () => { svc = await service(); });
  after(() => svc.server.close());

  it("stores the key and names the project once the service proves itself", async () => {
    const storage = memoryStorage();
    assert.deepEqual(await pair({ storage, fetch: svc.fetch }, formatCode(svc.code).toLowerCase()), { ok: true, project: svc.project });
    assert.deepEqual(storage.data.get("pairing"), { v: 1, key: svc.code });
    assert.deepEqual(await projectStatus({ storage, fetch: svc.fetch }), { paired: true, project: svc.project, message: null });
  });

  it("stores nothing for a wrong or malformed code", async () => {
    for (const input of ["AAAAA-AAAAA-AAAAA-AAAAA", "nope"]) {
      const storage = memoryStorage();
      assert.deepEqual(await pair({ storage, fetch: svc.fetch }, input), { ok: false, message: MESSAGES.notPaired });
      assert.equal(storage.data.has("pairing"), false);
    }
  });
});

describe("sending the draft", () => {
  let svc;
  before(async () => { svc = await service(); });
  after(() => svc.server.close());

  it("sends to the named project, confirms, and clears the draft", async () => {
    const storage = await pairedExtension(svc);
    await addOne(storage);
    assert.deepEqual(await sendDraft({ storage, fetch: svc.fetch }, svc.project), { ok: true, message: `Sent 1 comment to ${svc.project}.` });
    assert.equal(await loadDraft(storage), null);
    assert.equal((await readdir(join(svc.projectDir, ".feedbag/batches"))).length, 1);
  });

  it("sends only once when Send is clicked twice at the same moment", async () => {
    const storage = await pairedExtension(svc);
    await addOne(storage);
    let batchPosts = 0;
    // Hold both destination checks and release them together, the way a double-click lands.
    let release;
    const bothChecked = new Promise((r) => (release = r));
    let waiting = 0;
    const counting = async (url, init) => {
      if (url.endsWith("/v1/batches")) batchPosts++;
      const res = await svc.fetch(url, init);
      if (url.endsWith("/v1/project") && ++waiting === 2) release();
      if (url.endsWith("/v1/project")) await bothChecked;
      return res;
    };
    const results = await Promise.all([sendDraft({ storage, fetch: counting }, svc.project), sendDraft({ storage, fetch: counting }, svc.project)]);
    assert.equal(batchPosts, 1);
    assert.deepEqual(results.map((r) => r.ok).sort(), [false, true]);
    assert.deepEqual(results.find((r) => !r.ok), { ok: false, busy: true, message: "This draft is already sending." });
  });

  it("treats a service that cannot prove itself as not paired, and keeps the draft open", async () => {
    const storage = await pairedExtension(svc);
    await addOne(storage);
    await replaceCode(svc.configDir);
    assert.deepEqual(await sendDraft({ storage, fetch: svc.fetch }, svc.project), { ok: false, message: MESSAGES.notPaired });
    assert.equal((await loadDraft(storage)).state, "open");
    svc.code = (await loadPairing(svc.configDir)).code;
  });

  it("stops when the service now serves a different project", async () => {
    const storage = await pairedExtension(svc);
    await addOne(storage);
    assert.deepEqual(await sendDraft({ storage, fetch: svc.fetch }, "other-project"), {
      ok: false, message: `Feedbag is now serving ${svc.project}, not other-project. Check the destination and click Send again.`,
    });
    assert.equal((await loadDraft(storage)).state, "open");
  });

  it("gives a draft refused as already resolved a fresh id", async () => {
    const storage = await pairedExtension(svc);
    await addOne(storage);
    const draftId = (await loadDraft(storage)).id;
    const pairedFetch = svc.fetch;
    let batchId;
    const spyFetch = async (url, init) => {
      const res = await pairedFetch(url, init);
      if (url.endsWith("/v1/batches") && res.status === 200) batchId = JSON.parse(await res.clone().text()).batch;
      return res;
    };
    // Simulate a lost reply: the service saves, but the extension never hears back.
    const lossy = async (url, init) => {
      const res = await spyFetch(url, init);
      if (url.endsWith("/v1/batches")) throw new TypeError("fetch failed");
      return res;
    };
    assert.equal((await sendDraft({ storage, fetch: lossy }, svc.project)).ok, false);
    await resolveBatch(svc.projectDir, batchId, "done", new Date());
    await editComment(storage, 1, "Changed after it was resolved.");
    assert.deepEqual(await sendDraft({ storage, fetch: svc.fetch }, svc.project), {
      ok: false, message: "This feedback was already delivered and resolved. Send your changes as a new draft.",
    });
    const draft = await loadDraft(storage);
    assert.notEqual(draft.id, draftId);
    assert.equal(draft.state, "open");
  });

  it("refuses a draft over the size cap before sending", async () => {
    const storage = await pairedExtension(svc);
    const { number, comment, ...rest } = sendComment();
    await addComment(storage, { ...rest, comment: "huge", screenshot_png: rest.screenshot_png + "A".repeat(67108864) });
    assert.deepEqual(await sendDraft({ storage, fetch: svc.fetch }, svc.project), { ok: false, message: "This batch is 65 MB. Feedbag accepts up to 64 MB." });
  });
});

describe("no service running", () => {
  it("says no service is running when nothing answers", async () => {
    const svc = await service();
    const storage = await pairedExtension(svc);
    await addOne(storage);
    svc.server.close();
    assert.deepEqual(await projectStatus({ storage, fetch: svc.fetch }), { paired: true, project: null, message: MESSAGES.noService });
    assert.deepEqual(await sendDraft({ storage, fetch: svc.fetch }, svc.project), { ok: false, message: MESSAGES.noService });
  });
});
