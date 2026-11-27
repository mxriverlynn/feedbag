// The extension's service worker. It alone talks to the feedback service, writes the draft, and holds the key.
// The content script may only report picks; the comment form is an extension page reached by single-use token.
import { cleanElementFields, cleanAddress } from "./lib/protocol.js";
import { screenshotBox, closeupBox, captureScale } from "./lib/geometry.js";
import { loadDraft, nextNumber, addComment, editComment, removeComment, discardDraft, recoverAfterRestart } from "./lib/draft.js";
import { pair, projectStatus, sendDraft } from "./lib/client.js";

const local = chrome.storage.local;
const session = chrome.storage.session;
const CANT_RUN = "Feedbag can't run on this page.";
const NOT_SAVED = "This comment wasn't saved.";
const pickingTabs = new Set();
const claimedTokens = new Set();

recoverAfterRestart(local).then(updateBadge);

// ---------- picking ----------

async function startPicking(tab) {
  if (!tab?.id || !/^(https?|file):/.test(tab.url ?? "")) {
    await setError(CANT_RUN);
    return { ok: false, message: CANT_RUN };
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["vendor/finder.js", "content.js"] });
    await chrome.tabs.sendMessage(tab.id, { type: "feedbag/start" });
  } catch {
    await setError(CANT_RUN);
    return { ok: false, message: CANT_RUN };
  }
  pickingTabs.add(tab.id);
  await updateBadge();
  return { ok: true };
}

async function stopPicking(tabId) {
  pickingTabs.delete(tabId);
  try {
    await chrome.tabs.sendMessage(tabId, { type: "feedbag/stop" });
  } catch {
    // The page navigated away or closed; there is nothing left to stop.
  }
  await updateBadge();
  return { ok: true };
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-picking") return;
  const tab = await activeTab();
  if (pickingTabs.has(tab?.id)) await stopPicking(tab.id);
  else await startPicking(tab);
});

chrome.tabs.onRemoved.addListener((tabId) => pickingTabs.delete(tabId));
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === "loading" && pickingTabs.delete(tabId)) updateBadge();
});

// ---------- capture and annotation ----------

async function capturePick(tab, pick) {
  const draft = await loadDraft(local);
  if (draft?.state === "sending") return { ok: false, error: "sending" };
  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const image = { width: bitmap.width, height: bitmap.height };
  const dpr = captureScale(image, pick.viewport);
  const { element_box, extends_past_window } = screenshotBox(pick.rect, dpr, image);
  const number = await nextNumber(local);
  const screenshot_png = await annotate(bitmap, element_box, number, dpr);
  const closeup_png = await crop(bitmap, closeupBox(element_box, dpr, image));
  const token = crypto.randomUUID();
  await session.set({
    [`pick:${token}`]: {
      tabId: tab.id,
      rect: pick.rect,
      created_at: new Date().toISOString(),
      url: cleanAddress(pick.url),
      viewport: { width: pick.viewport.width, height: pick.viewport.height, device_pixel_ratio: pick.viewport.device_pixel_ratio },
      element_box,
      extends_past_window: extends_past_window || pick.extends_past_window,
      element: { ...cleanElementFields(pick.element), embedded_frame: Boolean(pick.element.embedded_frame) },
      screenshot_png,
      closeup_png,
    },
  });
  return { ok: true, token, number };
}

async function annotate(bitmap, box, number, dpr) {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0);
  const line = Math.max(2, Math.round(3 * dpr));
  ctx.strokeStyle = "#e5007a";
  ctx.lineWidth = line;
  ctx.strokeRect(box.x - line / 2, box.y - line / 2, box.width + line, box.height + line);
  const radius = Math.round(12 * dpr);
  const cx = Math.min(bitmap.width - radius, Math.max(radius, box.x));
  const cy = Math.min(bitmap.height - radius, Math.max(radius, box.y));
  ctx.fillStyle = "#e5007a";
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = `bold ${Math.round(13 * dpr)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(number), cx, cy);
  return toBase64(await canvas.convertToBlob({ type: "image/png" }));
}

async function crop(bitmap, box) {
  const canvas = new OffscreenCanvas(Math.max(1, box.width), Math.max(1, box.height));
  canvas.getContext("2d").drawImage(bitmap, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
  return toBase64(await canvas.convertToBlob({ type: "image/png" }));
}

async function toBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

// ---------- the comment form, by single-use token ----------

chrome.runtime.onConnect.addListener((port) => {
  const token = port.name.startsWith("feedbag-form:") ? port.name.slice("feedbag-form:".length) : null;
  if (!token || !isFormSender(port.sender) || claimedTokens.has(token)) return port.disconnect();
  claimedTokens.add(token);
  let text = "";
  let finished = false;

  port.onMessage.addListener(async (msg) => {
    if (finished) return;
    if (msg.type === "feedbag/text") text = String(msg.text ?? "");
    if (msg.type === "feedbag/cancel") {
      finished = true;
      await dropPick(token);
    }
    if (msg.type === "feedbag/save") {
      finished = true;
      const number = await savePick(token, String(msg.text ?? ""));
      port.postMessage(number ? { type: "feedbag/saved", number } : { type: "feedbag/error", message: NOT_SAVED });
    }
  });

  // A form closed by a reload or navigation keeps what was typed; an empty one drops the pick.
  port.onDisconnect.addListener(async () => {
    if (finished) return;
    if (text.trim()) await savePick(token, text);
    else await dropPick(token);
  });
});

function isFormSender(sender) {
  if (sender?.id !== chrome.runtime.id || !sender.url) return false;
  const url = new URL(sender.url);
  return url.protocol === "chrome-extension:" && url.pathname === "/form.html";
}

async function savePick(token, text) {
  const key = `pick:${token}`;
  const pick = (await session.get(key))[key];
  if (!pick || !text.trim()) return null;
  await session.remove(key);
  const { tabId, rect, ...comment } = pick;
  try {
    const number = await addComment(local, { ...comment, comment: text });
    await tellTab(tabId, { type: "feedbag/marker", number, rect });
    await updateBadge();
    return number;
  } catch {
    await setError(NOT_SAVED);
    return null;
  } finally {
    await tellTab(tabId, { type: "feedbag/close-form" });
  }
}

async function dropPick(token) {
  const key = `pick:${token}`;
  const pick = (await session.get(key))[key];
  await session.remove(key);
  if (pick) await tellTab(pick.tabId, { type: "feedbag/close-form" });
}

async function tellTab(tabId, message) {
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch {
    // The tab is gone or navigated; the draft is still saved.
  }
}

// ---------- popup and content-script messages ----------

const CONTENT_MESSAGES = new Set(["feedbag/pick", "feedbag/picking-off"]);

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || typeof msg?.type !== "string") return false;
  const fromExtensionPage = sender.url?.startsWith(`chrome-extension://${chrome.runtime.id}/`);
  if (!fromExtensionPage && !CONTENT_MESSAGES.has(msg.type)) return false;
  handle(msg, sender).then(reply, () => reply({ ok: false, message: NOT_SAVED }));
  return true;
});

async function handle(msg, sender) {
  const services = { storage: local, fetch: (...args) => fetch(...args) };
  switch (msg.type) {
    case "feedbag/pick":
      return capturePick(sender.tab, msg).catch(() => ({ ok: false, error: "capture_failed" }));
    case "feedbag/picking-off":
      pickingTabs.delete(sender.tab?.id);
      await updateBadge();
      return { ok: true };
    case "feedbag/status": {
      const tab = await activeTab();
      const status = await projectStatus(services);
      return {
        ...status,
        picking: pickingTabs.has(tab?.id),
        draft: await loadDraft(local),
        error: (await local.get("popup_error")).popup_error?.message ?? null,
      };
    }
    case "feedbag/pair":
      return pair(services, String(msg.code ?? ""));
    case "feedbag/start-picking":
      return startPicking(await activeTab());
    case "feedbag/stop-picking":
      return stopPicking((await activeTab())?.id);
    case "feedbag/send": {
      const result = await sendDraft(services, msg.project);
      if (result.ok) {
        for (const tabId of pickingTabs) await tellTab(tabId, { type: "feedbag/clear-markers" });
        await local.remove("popup_error");
      } else if (!result.busy) {
        // A second click while the first send is in flight is not an error worth keeping on screen.
        await setError(result.message);
      }
      await updateBadge();
      return result;
    }
    case "feedbag/discard":
      await discardDraft(local);
      for (const tabId of pickingTabs) await tellTab(tabId, { type: "feedbag/clear-markers" });
      await updateBadge();
      return { ok: true };
    case "feedbag/edit":
      await editComment(local, msg.number, String(msg.comment ?? ""));
      return { ok: true };
    case "feedbag/remove":
      await removeComment(local, msg.number);
      await updateBadge();
      return { ok: true };
    case "feedbag/dismiss-error":
      await local.remove("popup_error");
      return { ok: true };
    default:
      return { ok: false };
  }
}

async function setError(message) {
  await local.set({ popup_error: { message } });
}

async function updateBadge() {
  const count = (await loadDraft(local))?.comments.length ?? 0;
  const tab = await activeTab().catch(() => null);
  const picking = pickingTabs.has(tab?.id);
  await chrome.action.setBadgeText({ text: count ? String(count) : picking ? "•" : "" });
  await chrome.action.setBadgeBackgroundColor({ color: picking ? "#e5007a" : "#555" });
}

chrome.tabs.onActivated.addListener(() => updateBadge());
