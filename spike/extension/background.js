// Throwaway U0 spike. Runs the checks the implementation plan lists under "U0 checks".
const URL_BASE = "http://127.0.0.1:47821";

async function describeError(fn) {
  try { await fn(); return "no error"; } catch (e) { return `${e.name}: ${e.message}`; }
}

async function runChecks() {
  const lines = [`Chrome: ${navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0]}`, `Extension id: ${chrome.runtime.id}`];
  try {
    const res = await fetch(`${URL_BASE}/spike/hello`, { method: "POST", body: "hi" });
    const body = await res.json();
    lines.push(`1. POST from service worker: ${res.status === 200 ? "PASS" : "FAIL"} (status ${res.status})`);
    lines.push(`2. Origin seen by server: ${body.origin} -> ${body.origin === `chrome-extension://${chrome.runtime.id}` ? "PASS" : "FAIL"}`);
    lines.push(`4. X-Feedbag-Proof readable: ${res.headers.get("X-Feedbag-Proof") === "v1.spike" ? "PASS" : "FAIL"}`);
  } catch (e) {
    lines.push(`1. POST from service worker: FAIL (${e.name}: ${e.message})`);
  }
  const big = new Uint8Array(50 * 1024 * 1024);
  const t0 = Date.now();
  try {
    const res = await fetch(`${URL_BASE}/spike/big`, { method: "POST", body: big });
    const secs = (Date.now() - t0) / 1000;
    lines.push(`5. 50 MB POST: ${res.ok && secs < 30 ? "PASS" : "FAIL"} (${secs.toFixed(1)} s)`);
  } catch (e) {
    lines.push(`5. 50 MB POST: FAIL (${e.message})`);
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id && /^https?:/.test(tab.url ?? "")) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async () => {
        try { await fetch("http://127.0.0.1:47821/spike/hello", { method: "POST", body: "cs" }); return "fetch succeeded"; }
        catch (e) { return `blocked (${e.message})`; }
      },
    });
    lines.push(`6. Content-script fetch is blocked: ${result.startsWith("blocked") ? "PASS" : "FAIL"} (${result})`);
  } else {
    lines.push("6. Content-script fetch: open the popup on an http(s) page to run this check");
  }
  lines.push(`7. Error with nothing listening on 47822: ${await describeError(() => fetch("http://127.0.0.1:47822/"))}`);
  lines.push("3. Load this folder from a second path and confirm the extension id above is unchanged.");
  return lines;
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.type === "run-checks") { runChecks().then(reply); return true; }
});
