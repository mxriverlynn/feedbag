import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../service/mcp.js";
import { initStore, saveDraft, resolveBatch } from "../service/store.js";
import { validateSendBody, draftDigest } from "../extension/lib/protocol.js";
import { sendBody, sendComment } from "./helpers/fixtures.js";
import { tempProject } from "./helpers/tmp.js";

async function connect(projectDir) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createMcpServer(projectDir).connect(serverSide);
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(clientSide);
  return client;
}

async function save(dir, body, at) {
  const { draft } = validateSendBody(body);
  return (await saveDraft(dir, { draft, digest: await draftDigest(body.draft) }, new Date(at))).batch;
}

async function project() {
  const dir = await tempProject();
  await initStore(dir);
  const a = await save(dir, sendBody({ comments: [sendComment(), sendComment({ number: 2, url: "http://localhost:5173/cart" })] }), "2026-11-27T14:32:05Z");
  const b = await save(dir, sendBody({ id: "6a1d3b0f-4c9e-4d2f-8b88-3e5c7a2f9d14" }), "2026-11-27T15:10:10Z");
  return { dir, a, b, client: await connect(dir) };
}

const text = (result) => result.content.map((c) => c.text).join("");
const call = (client, name, args = {}) => client.callTool({ name, arguments: args });

describe("agent tools", () => {
  it("offers list_pending, get_batch, and resolve_batch", async () => {
    const { client } = await project();
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((t) => t.name), ["list_pending", "get_batch", "resolve_batch"]);
    assert.deepEqual(tools[2].inputSchema.required, ["batch", "note"]);
  });

  it("lists pending batches oldest first", async () => {
    const { client, a, b } = await project();
    assert.equal(text(await call(client, "list_pending")), [
      "2 pending Feedbag batches, oldest first:",
      `- ${a}: 2 comments on 2 pages, received 2026-11-27T14:32:05Z`,
      `- ${b}: 1 comment on 1 page, received 2026-11-27T15:10:10Z`,
      "Call get_batch with a batch id to read one.",
    ].join("\n"));
  });

  it("says nothing is pending in a project with no feedback", async () => {
    const client = await connect(await tempProject());
    assert.equal(text(await call(client, "list_pending")), "Nothing is pending in Feedbag for this project.");
  });

  it("returns a batch as the notice, a blank line, then JSON with image paths", async () => {
    const { client, dir, a } = await project();
    const output = text(await call(client, "get_batch", { batch: a }));
    const [notice, blank, ...rest] = output.split("\n");
    assert.match(notice, /^Everything under "page_content"/);
    assert.equal(blank, "");
    const batch = JSON.parse(rest.join("\n"));
    assert.equal(batch.status, "pending");
    assert.equal(batch.pages[0].comments[0].page_content.screenshot.path, join(dir, ".feedbag/batches", a, "1-screenshot-r1.png"));
  });

  it("strips invisible characters from page content again when reading", async () => {
    const { client, dir, a } = await project();
    const file = join(dir, ".feedbag/batches", a, "batch.json");
    const batch = JSON.parse(await readFile(file, "utf8"));
    batch.pages[0].comments[0].page_content.text = "Place\u200B order\u202E";
    await writeFile(file, JSON.stringify(batch));
    const output = JSON.parse(text(await call(client, "get_batch", { batch: a })).split("\n").slice(2).join("\n"));
    assert.equal(output.pages[0].comments[0].page_content.text, "Place order");
  });

  it("drops a query string or user info from the page address again when reading", async () => {
    const { client, dir, a } = await project();
    const file = join(dir, ".feedbag/batches", a, "batch.json");
    const batch = JSON.parse(await readFile(file, "utf8"));
    batch.pages[0].page_content.url = "http://admin:pw@localhost:5173/checkout?reset=s3cr3t#x";
    await writeFile(file, JSON.stringify(batch));
    const output = JSON.parse(text(await call(client, "get_batch", { batch: a })).split("\n").slice(2).join("\n"));
    assert.equal(output.pages[0].page_content.url, "http://localhost:5173/checkout");
  });

  it("names the pending batches when asked for one that does not exist", async () => {
    const { client, b, a } = await project();
    const result = await call(client, "get_batch", { batch: "../../.claude" });
    assert.equal(result.isError, true);
    assert.equal(text(result), `No such Feedbag batch: "../../.claude". Pending batches: ${a}, ${b}.`);
    const empty = await connect(await tempProject());
    assert.equal(text(await call(empty, "resolve_batch", { batch: "20261101-090000-aaaa", note: "x" })), 'No such Feedbag batch: "20261101-090000-aaaa". Nothing is pending.');
  });

  it("resolves a batch once and keeps the first resolution", async () => {
    const { client, a } = await project();
    assert.equal(text(await call(client, "resolve_batch", { batch: a, note: "Done: 1. Not done: 2." })),
      `Resolved ${a}. Your note is saved, labeled as written by the agent.`);
    const again = await call(client, "resolve_batch", { batch: a, note: "again" });
    assert.equal(again.isError, true);
    assert.match(text(again), new RegExp(`^Batch ${a} was already resolved at \\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\dZ\\. The first resolution is kept\\.$`));
  });

  it("requires a note of at most 2,000 characters", async () => {
    const { client, a } = await project();
    for (const note of ["", " ", "x".repeat(2001)]) {
      const result = await call(client, "resolve_batch", { batch: a, note });
      assert.equal(result.isError, true);
      assert.equal(text(result), "A note is required, at most 2,000 characters, naming any comment you did not complete.");
    }
  });
});
