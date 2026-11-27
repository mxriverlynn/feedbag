const out = document.getElementById("out");
document.getElementById("run").addEventListener("click", async () => {
  out.textContent = "Running...";
  const results = await chrome.runtime.sendMessage({ type: "run-checks" });
  out.textContent = results.join("\n");
});
