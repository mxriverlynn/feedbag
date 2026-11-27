import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { join, basename } from "node:path";
import { rm, symlink } from "node:fs/promises";
import { createFeedbagServer } from "../service/server.js";
import { loadPairing } from "../service/settings.js";
import { initStore, resolveBatch } from "../service/store.js";
import { sendBody, sendComment } from "./helpers/fixtures.js";
import { verifyResponse, sha256Hex, HOST, EXTENSION_ID, signRequest, MAX_BODY_BYTES } from "../extension/lib/protocol.js";
import { tempProject } from "./helpers/tmp.js";
import { rawRequest, provenRequest } from "./helpers/client.js";

async function startServer() {
  const projectDir = await tempProject();
  const configDir = join(await tempProject(), "feedbag");
  await initStore(projectDir);
  const { code } = await loadPairing(configDir);
  const server = createFeedbagServer({ projectDir, configDir });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, projectDir, configDir, code, project: basename(projectDir) };
}

async function isProven(code, res) {
  return verifyResponse(code, res.headers["x-feedbag-proof"], { nonce: res.nonce, status: res.status, bodyHash: await sha256Hex(res.body) });
}

describe("project route", () => {
  let ctx;
  before(async () => { ctx = await startServer(); });
  after(() => ctx.server.close());

  it("answers a proven request with the project name and a valid proof", async () => {
    const res = await provenRequest(ctx.server, { code: ctx.code, path: "/v1/project" });
    assert.equal(res.status, 200);
    assert.equal(res.headers["content-type"], "application/json; charset=utf-8");
    assert.deepEqual(JSON.parse(res.body), { project: ctx.project });
    assert.equal(await isProven(ctx.code, res), true);
  });

  it("marks the pairing as paired after the first proven request", async () => {
    await provenRequest(ctx.server, { code: ctx.code, path: "/v1/project" });
    assert.equal((await loadPairing(ctx.configDir)).paired, true);
  });
});

describe("rejections", () => {
  let ctx;
  before(async () => { ctx = await startServer(); });
  after(() => ctx.server.close());

  const ORIGIN = `chrome-extension://${EXTENSION_ID}`;

  function rejectionShape(res) {
    const { date, ...rest } = res.headers;
    return { status: res.status, headers: rest, body: res.body.toString() };
  }

  it("gives every failed check the same empty 404", async () => {
    const good = (path = "/v1/project") => signRequest(ctx.code, { method: "POST", path, bodyHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", ts: Date.now(), nonce: "AAAAAAAAAAAAAAAAAAAAAA" });
    const attempts = [
      await rawRequest(ctx.server, { method: "GET", path: "/v1/project", headers: { Host: HOST, Origin: ORIGIN } }),
      await rawRequest(ctx.server, { method: "OPTIONS", path: "/v1/project", headers: { Host: HOST, Origin: ORIGIN } }),
      await rawRequest(ctx.server, { path: "/v1/status", headers: { Host: HOST, Origin: ORIGIN, "X-Feedbag-Auth": await good("/v1/status") } }),
      await rawRequest(ctx.server, { path: "/v1/project", headers: { Host: "localhost:47821", Origin: ORIGIN, "X-Feedbag-Auth": await good() } }),
      await rawRequest(ctx.server, { path: "/v1/project", headers: { Host: HOST, "X-Feedbag-Auth": await good() } }),
      await rawRequest(ctx.server, { path: "/v1/project", headers: { Host: HOST, Origin: "https://evil.example", "X-Feedbag-Auth": await good() } }),
      await rawRequest(ctx.server, { path: "/v1/project", headers: { Host: HOST, Origin: ORIGIN, "X-Feedbag-Auth": "v1.bad" } }),
      await provenRequest(ctx.server, { code: "AAAAAAAAAAAAAAAAAAAA", path: "/v1/project" }),
    ];
    const shapes = attempts.map(rejectionShape);
    for (const shape of shapes) {
      assert.deepEqual(shape, shapes[0]);
    }
    assert.equal(shapes[0].status, 404);
    assert.equal(shapes[0].body, "");
    assert.equal(shapes[0].headers["content-length"], "0");
    assert.equal(shapes[0].headers["x-feedbag-proof"], undefined);
    assert.equal(Object.keys(shapes[0].headers).some((h) => h.startsWith("access-control")), false);
  });

  it("accepts a timestamp 30 seconds old and rejects one just past that", async () => {
    assert.equal((await provenRequest(ctx.server, { code: ctx.code, path: "/v1/project", ts: Date.now() - 29_000 })).status, 200);
    assert.equal((await provenRequest(ctx.server, { code: ctx.code, path: "/v1/project", ts: Date.now() - 31_000 })).status, 404);
  });

  it("rejects a replayed nonce", async () => {
    const first = await provenRequest(ctx.server, { code: ctx.code, path: "/v1/project" });
    assert.equal(first.status, 200);
    const replay = await provenRequest(ctx.server, { code: ctx.code, path: "/v1/project", nonce: first.nonce });
    assert.equal(replay.status, 404);
  });
});

describe("batch route", () => {
  let ctx;
  before(async () => { ctx = await startServer(); });
  after(() => ctx.server.close());

  const send = (value) => provenRequest(ctx.server, { code: ctx.code, path: "/v1/batches", body: Buffer.from(JSON.stringify(value)) });
  const json = (res) => JSON.parse(res.body);

  it("saves a new draft and names the project in a proven reply", async () => {
    const res = await send(sendBody());
    assert.equal(res.status, 200);
    assert.equal(await isProven(ctx.code, res), true);
    const body = json(res);
    assert.equal(body.result, "saved");
    assert.equal(body.project, ctx.project);
    assert.equal(body.comments, 1);
    assert.match(body.batch, /^[0-9]{8}-[0-9]{6}-[a-z2-7]{4}$/);
  });

  it("follows the re-send table for unchanged, replaced, and already-resolved drafts", async () => {
    const draft = sendBody({ id: "7b2e4c1a-5d6f-4e8a-9b0c-1d2e3f4a5b6c" });
    const saved = json(await send(draft));
    assert.deepEqual(json(await send(draft)), { ...saved, result: "unchanged" });
    draft.draft.comments[0].comment = "Bolder, please.";
    assert.deepEqual(json(await send(draft)), { ...saved, result: "replaced" });
    await resolveBatch(ctx.projectDir, saved.batch, "done", new Date());
    draft.draft.comments[0].comment = "Even bolder.";
    const refused = await send(draft);
    assert.equal(refused.status, 409);
    assert.deepEqual(json(refused), { error: "already_resolved", message: "This feedback was already delivered and resolved. Send your changes as a new draft." });
  });

  it("saves one batch when the same draft arrives twice at once", async () => {
    const draft = sendBody({ id: "8c3f5d2b-6e7a-4f9b-a0c1-2d3e4f5a6b7c" });
    const [a, b] = await Promise.all([send(draft), send(draft)]);
    assert.deepEqual([json(a).result, json(b).result].sort(), ["saved", "unchanged"]);
    assert.equal(json(a).batch, json(b).batch);
  });

  it("answers an invalid draft with its reason", async () => {
    const res = await send(sendBody({ comments: [sendComment({ number: 3, comment: "" })] }));
    assert.equal(res.status, 400);
    assert.deepEqual(json(res), { error: "invalid_batch", message: "Comment 3 has no text." });
  });

  it("answers a body that is not JSON as an invalid batch", async () => {
    const res = await provenRequest(ctx.server, { code: ctx.code, path: "/v1/batches", body: Buffer.from("not json") });
    assert.equal(res.status, 400);
    assert.equal(json(res).error, "invalid_batch");
  });

  it("answers a body over the size cap with a proven 413", async () => {
    const res = await provenRequest(ctx.server, { code: ctx.code, path: "/v1/batches", body: Buffer.alloc(MAX_BODY_BYTES + 1, 32) });
    assert.equal(res.status, 413);
    assert.equal(await isProven(ctx.code, res), true);
    assert.deepEqual(json(res), { error: "too_large", message: "This batch is 65 MB. Feedbag accepts up to 64 MB." });
  });

  it("answers a project whose feedback folder cannot be written", async () => {
    const broken = await startServer();
    await rm(join(broken.projectDir, ".feedbag"), { recursive: true });
    await symlink(await tempProject(), join(broken.projectDir, ".feedbag"));
    const res = await provenRequest(broken.server, { code: broken.code, path: "/v1/batches", body: Buffer.from(JSON.stringify(sendBody())) });
    broken.server.close();
    assert.equal(res.status, 500);
    assert.deepEqual(json(res), { error: "cannot_write", message: `Feedbag can't write to .feedbag in ${broken.project} (.feedbag is a symbolic link).` });
  });
});
