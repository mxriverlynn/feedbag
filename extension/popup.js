// The popup: picking controls, the draft grouped by page, Send and Discard, and pairing.
const app = document.getElementById("app");
const ask = (type, payload = {}) => chrome.runtime.sendMessage({ type, ...payload });
let toast = null;
let expanded = new Set();

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key.includes("-")) node.setAttribute(key, value);
    else node[key] = value;
  }
  node.append(...children.filter((c) => c != null));
  return node;
}

async function images(draft) {
  const keys = (draft?.comments ?? []).map((c) => `img:${c.number}:screenshot`);
  return keys.length ? chrome.storage.local.get(keys) : {};
}

async function render() {
  const status = await ask("feedbag/status");
  const draft = status.draft;
  const shots = await images(draft);
  const comments = draft?.comments ?? [];
  const sending = draft?.state === "sending";
  app.replaceChildren(...[
    status.error && el("div", { className: "error" }, el("span", { textContent: status.error }), el("button", { textContent: "Dismiss", onclick: () => act("feedbag/dismiss-error") })),
    toast && el("div", { className: "toast", textContent: toast }),
    status.message && status.message !== status.error && el("div", { className: "error" }, el("span", { textContent: status.message })),
    status.paired && status.project ? el("div", { className: "project", textContent: `Serving: ${status.project}` }) : pairing(status),
    el("div", { className: "row" }, el("button", {
      textContent: status.picking ? "Stop picking" : "Start picking",
      onclick: () => act(status.picking ? "feedbag/stop-picking" : "feedbag/start-picking"),
    })),
    ...draftList(comments, shots, sending),
    comments.length ? el("div", { className: "footer" },
      el("button", { textContent: "Discard", disabled: sending, onclick: () => discard(comments.length) }),
      el("button", {
        textContent: status.project ? `Send ${comments.length} ${comments.length === 1 ? "comment" : "comments"} to ${status.project}` : "No Feedbag service running",
        disabled: sending || !status.project,
        onclick: () => send(status.project),
      }),
    ) : el("p", { textContent: "No comments yet. Start picking, then click an element on the page." }),
  ].filter((c) => c != null));
}

function pairing(status) {
  if (status.paired) return null;
  const input = el("input", { placeholder: "Pairing code, e.g. K7Q2M-9XH4T-RW3PZ-B8N6C", "aria-label": "Pairing code" });
  return el("div", {}, el("div", { className: "row" }, input, el("button", {
    textContent: "Pair",
    onclick: async () => {
      const result = await ask("feedbag/pair", { code: input.value });
      toast = result.ok ? `Paired with ${result.project}.` : null;
      if (!result.ok) await chrome.storage.local.set({ popup_error: { message: result.message } });
      render();
    },
  })));
}

function draftList(comments, shots, sending) {
  const pages = new Map();
  for (const c of comments) {
    if (!pages.has(c.url)) pages.set(c.url, []);
    pages.get(c.url).push(c);
  }
  const out = [];
  for (const [url, list] of pages) {
    out.push(el("div", { className: "page", textContent: url }));
    for (const c of list) {
      const src = `data:image/png;base64,${shots[`img:${c.number}:screenshot`] ?? ""}`;
      if (expanded.has(c.number)) out.push(el("img", { className: "full", src, alt: `Screenshot for comment ${c.number}`, onclick: () => toggle(c.number) }));
      out.push(el("div", { className: "comment" },
        el("div", { className: "num", textContent: String(c.number) }),
        el("img", { className: "thumb", src, alt: `Open the screenshot for comment ${c.number}`, onclick: () => toggle(c.number) }),
        el("div", {},
          el("div", { textContent: c.comment }),
          el("div", { className: "actions" },
            el("button", { textContent: "Edit", disabled: sending, onclick: () => edit(c) }),
            el("button", { textContent: "Remove", disabled: sending, onclick: () => remove(c.number) }),
          ),
        ),
      ));
    }
  }
  return out;
}

function toggle(number) {
  expanded.has(number) ? expanded.delete(number) : expanded.add(number);
  render();
}

function edit(c) {
  const text = prompt(`Edit comment ${c.number}`, c.comment);
  if (text != null && text.trim()) act("feedbag/edit", { number: c.number, comment: text });
}

function remove(number) {
  if (confirm(`Remove comment ${number}? This can't be undone.`)) act("feedbag/remove", { number });
}

function discard(count) {
  if (confirm(`Discard all ${count} ${count === 1 ? "comment" : "comments"}? This can't be undone.`)) act("feedbag/discard");
}

async function send(project) {
  toast = null;
  const result = await ask("feedbag/send", { project });
  if (result.busy) return;
  toast = result.ok ? result.message : null;
  render();
}

async function act(type, payload) {
  toast = null;
  await ask(type, payload);
  render();
}

render();
