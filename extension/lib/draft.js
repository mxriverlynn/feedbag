// The one draft batch, kept in chrome.storage.local (or any store with the same get/set/remove shape).
// Images are written before the draft record that refers to them, so a stored draft never points at a missing image.

const imageKeys = (number) => [`img:${number}:screenshot`, `img:${number}:closeup`];

// Storage calls are asynchronous, so every read-then-write of the draft runs one at a time for a given storage.
// Without this, two quick clicks can both read "open" and both send, or both take the same comment number.
const queues = new WeakMap();
function queued(task) {
  return (storage, ...rest) => {
    const run = (queues.get(storage) ?? Promise.resolve()).then(() => task(storage, ...rest), () => task(storage, ...rest));
    queues.set(storage, run.catch(() => {}));
    return run;
  };
}

export async function loadDraft(storage) {
  return (await storage.get("draft")).draft ?? null;
}

export async function nextNumber(storage) {
  return (await loadDraft(storage))?.next_number ?? 1;
}

async function openDraft(storage) {
  const draft = (await loadDraft(storage)) ?? { v: 1, id: crypto.randomUUID(), state: "open", next_number: 1, comments: [] };
  if (draft.state === "sending") throw new Error("The draft is sending.");
  return draft;
}

export const addComment = queued(async function addComment(storage, c) {
  const draft = await openDraft(storage);
  const number = draft.next_number;
  const [screenshotKey, closeupKey] = imageKeys(number);
  try {
    await storage.set({ [screenshotKey]: c.screenshot_png, [closeupKey]: c.closeup_png });
    draft.comments.push({
      number,
      comment: c.comment,
      created_at: c.created_at,
      url: c.url,
      viewport: c.viewport,
      element_box: c.element_box,
      extends_past_window: c.extends_past_window,
      element: c.element,
    });
    draft.next_number = number + 1;
    await storage.set({ draft });
  } catch (e) {
    await storage.remove(imageKeys(number));
    throw e;
  }
  return number;
});

export const editComment = queued(async function editComment(storage, number, text) {
  const draft = await openDraft(storage);
  const comment = draft.comments.find((c) => c.number === number);
  if (comment) comment.comment = text;
  await storage.set({ draft });
});

export const removeComment = queued(async function removeComment(storage, number) {
  const draft = await openDraft(storage);
  draft.comments = draft.comments.filter((c) => c.number !== number);
  await storage.set({ draft });
  await storage.remove(imageKeys(number));
});

export const discardDraft = queued(async function discardDraft(storage) {
  const draft = await loadDraft(storage);
  const keys = (draft?.comments ?? []).flatMap((c) => imageKeys(c.number));
  await storage.remove(["draft", ...keys]);
});

export const clearSentDraft = discardDraft;

export async function buildSendBody(storage) {
  const draft = await loadDraft(storage);
  const images = await storage.get(draft.comments.flatMap((c) => imageKeys(c.number)));
  const comments = draft.comments.map((c) => {
    const [screenshotKey, closeupKey] = imageKeys(c.number);
    return { ...c, screenshot_png: images[screenshotKey], closeup_png: images[closeupKey] };
  });
  return { format: "feedbag-send/1", draft: { id: draft.id, comments } };
}

const setState = queued(async function setState(storage, from, to) {
  const draft = await loadDraft(storage);
  if (!draft || draft.state !== from) return false;
  draft.state = to;
  await storage.set({ draft });
  return true;
});

export const beginSending = (storage) => setState(storage, "open", "sending");
export const endSending = (storage) => setState(storage, "sending", "open");
export const recoverAfterRestart = endSending;

export const renewDraftId = queued(async function renewDraftId(storage) {
  const draft = await loadDraft(storage);
  draft.id = crypto.randomUUID();
  await storage.set({ draft });
});
