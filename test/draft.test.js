import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  loadDraft, nextNumber, addComment, editComment, removeComment, discardDraft,
  buildSendBody, beginSending, endSending, recoverAfterRestart, renewDraftId, clearSentDraft,
} from "../extension/lib/draft.js";
import { sendComment } from "./helpers/fixtures.js";
import { memoryStorage } from "./helpers/storage.js";

function pick(overrides = {}) {
  const { number, comment, ...rest } = sendComment(overrides);
  return rest;
}

async function withComments(storage, count) {
  for (let i = 0; i < count; i++) await addComment(storage, { ...pick(), comment: `Comment ${i + 1}` });
}

describe("saving comments to the draft", () => {
  it("starts a draft with the first comment and numbers it 1", async () => {
    const storage = memoryStorage();
    assert.equal(await nextNumber(storage), 1);
    assert.equal(await addComment(storage, { ...pick(), comment: "Bigger text." }), 1);
    const draft = await loadDraft(storage);
    assert.match(draft.id, /^[0-9a-f-]{36}$/);
    assert.equal(draft.state, "open");
    assert.equal(draft.next_number, 2);
    assert.equal(draft.comments[0].comment, "Bigger text.");
    assert.equal(draft.comments[0].screenshot_png, undefined);
    assert.equal(storage.data.get("img:1:screenshot"), pick().screenshot_png);
  });

  it("never reuses a number, so removing one leaves a gap", async () => {
    const storage = memoryStorage();
    await withComments(storage, 3);
    await removeComment(storage, 2);
    assert.equal(await addComment(storage, { ...pick(), comment: "Fourth" }), 4);
    assert.deepEqual((await loadDraft(storage)).comments.map((c) => c.number), [1, 3, 4]);
    assert.equal(storage.data.has("img:2:screenshot"), false);
  });

  it("edits a comment's text", async () => {
    const storage = memoryStorage();
    await withComments(storage, 2);
    await editComment(storage, 2, "Reworded.");
    assert.equal((await loadDraft(storage)).comments[1].comment, "Reworded.");
  });

  it("leaves the draft untouched when a write fails", async () => {
    const storage = memoryStorage({ failSetWhen: (items) => Object.keys(items).some((k) => k.startsWith("img:2")) });
    await withComments(storage, 1);
    await assert.rejects(addComment(storage, { ...pick(), comment: "Too big" }));
    assert.deepEqual((await loadDraft(storage)).comments.map((c) => c.number), [1]);
    assert.equal(storage.data.has("img:2:screenshot"), false);
  });

  it("discards the whole draft and its images", async () => {
    const storage = memoryStorage();
    await withComments(storage, 2);
    await discardDraft(storage);
    assert.equal(await loadDraft(storage), null);
    assert.equal(storage.data.size, 0);
    assert.equal(await nextNumber(storage), 1);
  });
});

describe("sending the draft", () => {
  it("builds the send body in the pinned order with images", async () => {
    const storage = memoryStorage();
    await withComments(storage, 2);
    await removeComment(storage, 1);
    const body = await buildSendBody(storage);
    const draft = await loadDraft(storage);
    assert.deepEqual(Object.keys(body), ["format", "draft"]);
    assert.equal(body.format, "feedbag-send/1");
    assert.equal(body.draft.id, draft.id);
    assert.deepEqual(Object.keys(body.draft.comments[0]), Object.keys(sendComment()));
    assert.equal(body.draft.comments[0].number, 2);
    assert.equal(body.draft.comments[0].closeup_png, pick().closeup_png);
    assert.equal(JSON.stringify(await buildSendBody(storage)), JSON.stringify(body));
  });

  it("locks the draft while sending and refuses changes", async () => {
    const storage = memoryStorage();
    await withComments(storage, 1);
    assert.equal(await beginSending(storage), true);
    assert.equal(await beginSending(storage), false);
    await assert.rejects(addComment(storage, { ...pick(), comment: "late" }), /sending/);
    await assert.rejects(editComment(storage, 1, "x"), /sending/);
    await endSending(storage);
    assert.equal((await loadDraft(storage)).state, "open");
  });

  it("lets only one of two simultaneous sends take the lock", async () => {
    const storage = memoryStorage();
    await withComments(storage, 1);
    const taken = await Promise.all([beginSending(storage), beginSending(storage)]);
    assert.deepEqual(taken.sort(), [false, true]);
  });

  it("keeps both of two comments saved at the same moment", async () => {
    const storage = memoryStorage();
    const numbers = await Promise.all([
      addComment(storage, { ...pick(), comment: "first" }),
      addComment(storage, { ...pick(), comment: "second" }),
    ]);
    assert.deepEqual(numbers.sort(), [1, 2]);
    assert.deepEqual((await loadDraft(storage)).comments.map((c) => c.comment).sort(), ["first", "second"]);
  });

  it("reopens a draft that was sending when the extension stopped", async () => {
    const storage = memoryStorage();
    await withComments(storage, 1);
    await beginSending(storage);
    await recoverAfterRestart(storage);
    assert.equal((await loadDraft(storage)).state, "open");
  });

  it("gives a refused draft a fresh id and clears a sent one", async () => {
    const storage = memoryStorage();
    await withComments(storage, 1);
    const before = (await loadDraft(storage)).id;
    await renewDraftId(storage);
    assert.notEqual((await loadDraft(storage)).id, before);
    await clearSentDraft(storage);
    assert.equal(storage.data.size, 0);
  });
});
