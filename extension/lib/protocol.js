// Shared by the extension and the service. Uses only APIs present in both Chrome and Node 22+.

export const PORT = 47821;
export const HOST = "127.0.0.1:47821";
export const EXTENSION_ID = "ohmlmlnefbockljlmajpbjjiekpfcgbb";
export const CLOCK_SKEW_MS = 30000;
export const NONCE_TTL_MS = 60000;
export const NONCE_CACHE_MAX = 10000;

const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function normalizeCode(input) {
  const code = input.toUpperCase().replace(/[\s-]/g, "").replace(/[IL]/g, "1").replace(/O/g, "0");
  return /^[0-9A-HJKMNP-TV-Z]{20}$/.test(code) ? code : null;
}

export function generateCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(bytes, (b) => CODE_ALPHABET[b & 31]).join("");
}

export function formatCode(code) {
  return code.match(/.{5}/g).join("-");
}

const encoder = new TextEncoder();
const AUTH_GRAMMAR = /^v1\.([0-9]{13})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

function toBase64Url(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function hmacKey(code, usage) {
  return crypto.subtle.importKey("raw", encoder.encode(code), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}

export async function sha256Hex(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

function requestInput({ method, path, bodyHash, ts, nonce }) {
  return encoder.encode(`feedbag-v1\nreq\n${method}\n${path}\n${ts}\n${nonce}\n${bodyHash}`);
}

async function macOf(code, input) {
  const key = await hmacKey(code, "sign");
  return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, input)));
}

async function macMatches(code, mac, input) {
  const key = await hmacKey(code, "verify");
  return crypto.subtle.verify("HMAC", key, fromBase64Url(mac), input);
}

export async function signRequest(code, fields) {
  return `v1.${fields.ts}.${fields.nonce}.${await macOf(code, requestInput(fields))}`;
}

export function parseAuth(header) {
  const match = AUTH_GRAMMAR.exec(header ?? "");
  return match ? { ts: Number(match[1]), nonce: match[2], mac: match[3] } : null;
}

export async function verifyRequest(code, header, { method, path, bodyHash }) {
  const auth = parseAuth(header);
  if (!auth) return null;
  const { ts, nonce, mac } = auth;
  const ok = await macMatches(code, mac, requestInput({ method, path, bodyHash, ts, nonce }));
  return ok ? { ts, nonce } : null;
}

const PROOF_GRAMMAR = /^v1\.([A-Za-z0-9_-]{43})$/;

function responseInput({ nonce, status, bodyHash }) {
  return encoder.encode(`feedbag-v1\nres\n${nonce}\n${status}\n${bodyHash}`);
}

export async function signResponse(code, fields) {
  return `v1.${await macOf(code, responseInput(fields))}`;
}

export async function verifyResponse(code, proof, fields) {
  const match = PROOF_GRAMMAR.exec(proof ?? "");
  if (!match) return false;
  return macMatches(code, match[1], responseInput(fields));
}

export function newNonce() {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
}

const INVISIBLE = /[\u{E0000}-\u{E007F}‪-‮⁦-⁩‎‏؜​-‍⁠﻿\u0000-\u0009\u000B-\u001F]/gu;

export function cleanPageText(text, cap) {
  const chars = Array.from(String(text).replace(INVISIBLE, ""));
  return chars.length > cap ? chars.slice(0, cap).join("") + "…[truncated]" : chars.join("");
}

export function pageAddress(href) {
  const u = new URL(href);
  return `${u.protocol}//${u.host}${u.pathname}`;
}

// The address rule plus cleaning, applied wherever a page address is stored or handed to the agent.
// An address that cannot be parsed is dropped rather than passed through.
export function cleanAddress(href) {
  try {
    return cleanPageText(pageAddress(href), CAPS.url);
  } catch {
    return "";
  }
}

export function redactHtml(html) {
  return html.replace(/<input\b[^>]*>/gi, (tag) => {
    if (!/\btype\s*=\s*["']?(hidden|password)\b/i.test(tag)) return tag;
    return tag.replace(/\bvalue\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, (m) => m.replace(/=.*/s, '="[redacted]"'));
  });
}

export const MAX_BODY_BYTES = 67108864;
export const CAPS = { text: 500, selector: 500, html_excerpt: 1000, url: 2048, note: 2000 };

const STYLE_KEYS = ["color", "background-color", "font-family", "font-size", "font-weight", "line-height", "text-align", "display", "padding", "margin", "border", "border-radius"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PNG_PREFIX = "iVBORw0KGgo";

const isNumber = (n) => typeof n === "number" && Number.isFinite(n);
const isString = (s) => typeof s === "string";

function cleanComment(c, previousNumber) {
  const n = c?.number;
  if (!Number.isInteger(n) || n < 1 || n <= previousNumber) return { message: "Comments must have increasing, unique numbers." };
  if (!isString(c.comment) || c.comment.trim() === "") return { message: `Comment ${n} has no text.` };
  if (!isString(c.screenshot_png) || !c.screenshot_png.startsWith(PNG_PREFIX) || !isString(c.closeup_png) || !c.closeup_png.startsWith(PNG_PREFIX)) {
    return { message: `Comment ${n} has an image that is not a PNG.` };
  }
  const e = c.element;
  const shapeOk = isString(c.created_at) && !Number.isNaN(Date.parse(c.created_at)) && isString(c.url)
    && isNumber(c.viewport?.width) && isNumber(c.viewport?.height) && isNumber(c.viewport?.device_pixel_ratio)
    && ["x", "y", "width", "height"].every((k) => isNumber(c.element_box?.[k]))
    && typeof c.extends_past_window === "boolean" && typeof e?.embedded_frame === "boolean"
    && ["selector", "tag", "text", "html_excerpt"].every((k) => isString(e?.[k])) && typeof e.styles === "object" && e.styles !== null;
  const url = shapeOk && cleanAddress(c.url);
  if (!url) return { message: `Comment ${n} is missing page details.` };
  return {
    comment: {
      number: n,
      comment: c.comment,
      created_at: c.created_at,
      url,
      viewport: { width: c.viewport.width, height: c.viewport.height, device_pixel_ratio: c.viewport.device_pixel_ratio },
      element_box: { x: c.element_box.x, y: c.element_box.y, width: c.element_box.width, height: c.element_box.height },
      extends_past_window: c.extends_past_window,
      element: { ...cleanElementFields(e), embedded_frame: e.embedded_frame },
      screenshot_png: c.screenshot_png,
      closeup_png: c.closeup_png,
    },
  };
}

// Applied wherever page-derived element details are written or handed to the agent.
export function cleanElementFields(e) {
  const styles = {};
  for (const key of STYLE_KEYS) if (isString(e.styles?.[key])) styles[key] = cleanPageText(e.styles[key], 100);
  return {
    selector: cleanPageText(e.selector ?? "", CAPS.selector),
    tag: cleanPageText(e.tag ?? "", 50),
    text: cleanPageText(e.text ?? "", CAPS.text),
    html_excerpt: cleanPageText(redactHtml(e.html_excerpt ?? ""), CAPS.html_excerpt),
    styles,
  };
}

export function validateSendBody(body) {
  if (body?.format !== "feedbag-send/1" || !UUID.test(body.draft?.id ?? "") || !Array.isArray(body.draft.comments) || body.draft.comments.length === 0) {
    return { ok: false, message: "This is not a Feedbag draft." };
  }
  const comments = [];
  let previous = 0;
  for (const c of body.draft.comments) {
    const result = cleanComment(c, previous);
    if (result.message) return { ok: false, message: result.message };
    comments.push(result.comment);
    previous = c.number;
  }
  return { ok: true, draft: { id: body.draft.id, comments } };
}

export async function draftDigest(draft) {
  return "sha256:" + (await sha256Hex(encoder.encode(JSON.stringify(draft))));
}

export function tooLargeMessage(bytes) {
  return `This batch is ${Math.ceil(bytes / 1048576)} MB. Feedbag accepts up to ${MAX_BODY_BYTES / 1048576} MB.`;
}
