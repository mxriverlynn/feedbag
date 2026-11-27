// The feedback service's HTTP surface: two proven routes, and one identical reply for everything else.
import http from "node:http";
import { createHash } from "node:crypto";
import { basename } from "node:path";
import {
  HOST, EXTENSION_ID, CLOCK_SKEW_MS, NONCE_TTL_MS, NONCE_CACHE_MAX, MAX_BODY_BYTES,
  parseAuth, verifyRequest, signResponse, sha256Hex, validateSendBody, draftDigest, tooLargeMessage,
} from "../extension/lib/protocol.js";
import { loadPairing, markPaired } from "./settings.js";
import { saveDraft } from "./store.js";

const ROUTES = new Set(["/v1/project", "/v1/batches"]);

export function createFeedbagServer({ projectDir, configDir }) {
  const project = basename(projectDir);
  const nonces = new Map();
  // Batches are written one at a time, so two arrivals of the same draft cannot both look new.
  let writes = Promise.resolve();
  const oneAtATime = (task) => {
    const run = writes.then(task, task);
    writes = run.catch(() => {});
    return run;
  };

  return http.createServer(async (req, res) => {
    try {
      const accepted = await checkRequest(req, nonces);
      if (!accepted) return reject(res);
      const { code, nonce, body, tooLarge } = accepted;
      const reply = (status, value) => sendProven(res, { code, nonce, status, value });
      if (req.url === "/v1/project") return reply(200, { project });
      return reply(...(await oneAtATime(() => handleBatch({ project, projectDir, body, tooLarge }))));
    } catch {
      return reject(res);
    }
  });

  async function checkRequest(req, nonces) {
    if (req.method !== "POST" || !ROUTES.has(req.url)) return null;
    if (req.headers.host !== HOST) return null;
    if (req.headers.origin !== `chrome-extension://${EXTENSION_ID}`) return null;
    const auth = parseAuth(req.headers["x-feedbag-auth"]);
    if (!auth) return null;
    const now = Date.now();
    if (Math.abs(now - auth.ts) > CLOCK_SKEW_MS) return null;
    expireNonces(nonces, now);
    if (nonces.has(auth.nonce) || nonces.size >= NONCE_CACHE_MAX) return null;
    const { body, bodyHash, tooLarge } = await readBody(req);
    const { code, paired } = await loadPairing(configDir);
    const verified = await verifyRequest(code, req.headers["x-feedbag-auth"], { method: "POST", path: req.url, bodyHash });
    if (!verified) return null;
    nonces.set(auth.nonce, now);
    if (!paired) await markPaired(configDir);
    return { code, nonce: auth.nonce, body, tooLarge };
  }
}

const ALREADY_RESOLVED = "This feedback was already delivered and resolved. Send your changes as a new draft.";

async function handleBatch({ project, projectDir, body, tooLarge }) {
  if (tooLarge) return [413, { error: "too_large", message: tooLargeMessage(tooLarge) }];
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    return [400, { error: "invalid_batch", message: "This is not a Feedbag draft." }];
  }
  const checked = validateSendBody(parsed);
  if (!checked.ok) return [400, { error: "invalid_batch", message: checked.message }];
  const saved = await saveDraft(projectDir, { draft: checked.draft, digest: await draftDigest(parsed.draft) }, new Date());
  if (saved.error === "already_resolved") return [409, { error: "already_resolved", message: ALREADY_RESOLVED }];
  if (saved.error === "cannot_write") {
    return [500, { error: "cannot_write", message: `Feedbag can't write to .feedbag in ${project} (${saved.reason}).` }];
  }
  return [200, { result: saved.result, project, batch: saved.batch, comments: saved.comments }];
}

function expireNonces(nonces, now) {
  for (const [nonce, seen] of nonces) {
    if (now - seen > NONCE_TTL_MS) nonces.delete(nonce);
  }
}

// Keeps at most MAX_BODY_BYTES in memory but hashes every byte, so an oversized body can still be proven and answered.
function readBody(req) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      hash.update(chunk);
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) chunks.push(chunk);
    });
    req.on("end", () => resolve({ body: Buffer.concat(chunks), bodyHash: hash.digest("hex"), tooLarge: size > MAX_BODY_BYTES ? size : 0 }));
    req.on("error", reject);
  });
}

function reject(res) {
  res.writeHead(404, { "Content-Length": 0 });
  res.end();
}

async function sendProven(res, { code, nonce, status, value }) {
  const body = Buffer.from(JSON.stringify(value));
  const proof = await signResponse(code, { nonce, status, bodyHash: await sha256Hex(body) });
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": body.length, "X-Feedbag-Proof": proof });
  res.end(body);
}
