// Shared by the extension and the service. Uses only APIs present in both Chrome and Node 22+.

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

export async function verifyRequest(code, header, { method, path, bodyHash }) {
  const match = AUTH_GRAMMAR.exec(header ?? "");
  if (!match) return null;
  const [, tsText, nonce, mac] = match;
  const ts = Number(tsText);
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
