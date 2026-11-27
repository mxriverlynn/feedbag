// The comment form. It runs as an extension page inside a frame, so the reviewed page's scripts cannot read or
// change what the developer types. It reaches its pick only through the single-use token in its URL.
const port = chrome.runtime.connect({ name: `feedbag-form:${location.hash.slice(1)}` });
const box = document.getElementById("comment");
const error = document.getElementById("error");

function save() {
  if (!box.value.trim()) {
    error.textContent = "A comment is required.";
    return;
  }
  port.postMessage({ type: "feedbag/save", text: box.value });
}

function cancel() {
  if (box.value.trim() && !confirm("Discard this comment?")) return;
  port.postMessage({ type: "feedbag/cancel" });
}

box.addEventListener("input", () => {
  error.textContent = "";
  port.postMessage({ type: "feedbag/text", text: box.value });
});
document.getElementById("save").addEventListener("click", save);
document.getElementById("cancel").addEventListener("click", cancel);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    cancel();
  } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    save();
  }
});
port.onMessage.addListener((msg) => {
  if (msg.type === "feedbag/error") error.textContent = msg.message;
});
box.focus();
