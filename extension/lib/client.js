// How the extension talks to the feedback service: every request is proven, and nothing in a reply is trusted
// until the reply's own proof checks out.
import { PORT, MAX_BODY_BYTES, normalizeCode, signRequest, verifyResponse, sha256Hex, newNonce, tooLargeMessage } from "./protocol.js";
import { buildSendBody, beginSending, endSending, renewDraftId, clearSentDraft } from "./draft.js";

const BASE_URL = `http://127.0.0.1:${PORT}`;
const encoder = new TextEncoder();

export const MESSAGES = {
  noService: "No Feedbag service running. Start one in your project folder.",
  notPaired: "Not paired. Feedbag couldn't confirm the service on this computer. If it's running, enter its pairing code.",
};

async function provenPost(fetch, code, path, bodyText = "") {
  const body = encoder.encode(bodyText);
  const nonce = newNonce();
  const auth = await signRequest(code, { method: "POST", path, bodyHash: await sha256Hex(body), ts: Date.now(), nonce });
  let res;
  try {
    res = await fetch(BASE_URL + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Feedbag-Auth": auth },
      body: bodyText,
    });
  } catch {
    return { kind: "unreachable" };
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  const proven = await verifyResponse(code, res.headers.get("X-Feedbag-Proof"), { nonce, status: res.status, bodyHash: await sha256Hex(bytes) });
  if (!proven) return { kind: "unproven" };
  return { kind: "proven", status: res.status, value: JSON.parse(new TextDecoder().decode(bytes)) };
}

const failure = (reply) => ({ ok: false, message: reply.kind === "unreachable" ? MESSAGES.noService : reply.value?.message ?? MESSAGES.notPaired });

async function storedKey(storage) {
  return (await storage.get("pairing")).pairing?.key ?? null;
}

export async function pair({ storage, fetch }, input) {
  const code = normalizeCode(input);
  if (!code) return { ok: false, message: MESSAGES.notPaired };
  const reply = await provenPost(fetch, code, "/v1/project");
  if (reply.kind !== "proven") return failure(reply);
  await storage.set({ pairing: { v: 1, key: code } });
  return { ok: true, project: reply.value.project };
}

export async function projectStatus({ storage, fetch }) {
  const key = await storedKey(storage);
  if (!key) return { paired: false, project: null, message: MESSAGES.notPaired };
  const reply = await provenPost(fetch, key, "/v1/project");
  if (reply.kind === "proven") return { paired: true, project: reply.value.project, message: null };
  return { paired: reply.kind === "unreachable", project: null, message: failure(reply).message };
}

export async function sendDraft({ storage, fetch }, expectedProject) {
  const key = await storedKey(storage);
  if (!key) return { ok: false, message: MESSAGES.notPaired };
  const check = await provenPost(fetch, key, "/v1/project");
  if (check.kind !== "proven") return failure(check);
  if (check.value.project !== expectedProject) {
    return { ok: false, message: `Feedbag is now serving ${check.value.project}, not ${expectedProject}. Check the destination and click Send again.` };
  }
  const bodyText = JSON.stringify(await buildSendBody(storage));
  const size = encoder.encode(bodyText).length;
  if (size > MAX_BODY_BYTES) return { ok: false, message: tooLargeMessage(size) };
  if (!(await beginSending(storage))) return { ok: false, busy: true, message: "This draft is already sending." };
  const reply = await provenPost(fetch, key, "/v1/batches", bodyText);
  await endSending(storage);
  if (reply.kind === "proven" && reply.status === 200) {
    await clearSentDraft(storage);
    const n = reply.value.comments;
    return { ok: true, message: `Sent ${n} ${n === 1 ? "comment" : "comments"} to ${reply.value.project}.` };
  }
  if (reply.kind === "proven" && reply.value.error === "already_resolved") await renewDraftId(storage);
  return failure(reply);
}
