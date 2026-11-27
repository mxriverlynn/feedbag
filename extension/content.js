// Injected into the page being reviewed, in the extension's isolated world. It only reports picks to the
// background; it never sees comment text, and it never reads anything back from the page's DOM it wrote itself.
(() => {
  if (globalThis.feedbagContent) return;
  globalThis.feedbagContent = true;

  const STYLE_KEYS = ["color", "background-color", "font-family", "font-size", "font-weight", "line-height", "text-align", "display", "padding", "margin", "border", "border-radius"];
  const host = document.createElement("feedbag-overlay");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      .outline { position: fixed; pointer-events: none; border: 2px solid #e5007a; background: rgba(229,0,122,.08); z-index: 2147483646; display: none; }
      .label { position: fixed; pointer-events: none; background: #e5007a; color: #fff; font: 12px system-ui, sans-serif; padding: 2px 6px; border-radius: 3px; z-index: 2147483647; display: none; white-space: nowrap; }
      .marker { position: fixed; pointer-events: none; width: 22px; height: 22px; border-radius: 50%; background: #e5007a; color: #fff; font: bold 12px/22px system-ui, sans-serif; text-align: center; z-index: 2147483646; }
      .notice { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); background: #222; color: #fff; font: 13px system-ui, sans-serif; padding: 8px 12px; border-radius: 6px; z-index: 2147483647; }
      .frame-catcher { position: fixed; background: rgba(255, 255, 255, 0.004); z-index: 2147483645; cursor: crosshair; }
      iframe { position: fixed; width: 340px; height: 170px; border: 1px solid #ccc; border-radius: 8px; box-shadow: 0 6px 24px rgba(0,0,0,.25); background: #fff; z-index: 2147483647; }
    </style>
    <div class="outline"></div><div class="label"></div><div class="markers"></div>`;
  const outline = root.querySelector(".outline");
  const label = root.querySelector(".label");
  const markers = root.querySelector(".markers");

  let picking = false;
  let target = null;
  let pointerTarget = null;
  let pointer = null;
  const childTrail = [];
  let form = null;
  // True from a click until its capture returns, so a double-click makes one pick, not two forms.
  let capturing = false;
  let catcher = null;

  const isOurs = (el) => el === host;

  function show() {
    if (!host.isConnected) document.documentElement.append(host);
    host.style.display = "";
  }

  function frameLabel(el) {
    return el.tagName === "IFRAME" || el.tagName === "FRAME" ? "  ·  embedded frame, picked as a whole" : "";
  }

  function drawTarget() {
    if (!target || form) {
      outline.style.display = label.style.display = "none";
      return;
    }
    const r = target.getBoundingClientRect();
    Object.assign(outline.style, { display: "block", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    label.textContent = `${target.tagName.toLowerCase()} ${Math.round(r.width)}×${Math.round(r.height)}  ·  ↑ parent  ↓ child${frameLabel(target)}`;
    Object.assign(label.style, { display: "block", left: `${Math.max(0, r.left)}px`, top: `${Math.max(0, r.top - 22)}px` });
  }

  // Once a frame from another site has loaded, pointer events over it go to that frame's own document, and the page
  // never sees them. (Chrome also ignores a fully transparent layer when routing those events, hence the faint
  // background on the catcher.) While picking, each frame gets a transparent catcher on top, so hovering and clicking it picks the
  // frame as a whole. The catchers cover only the frames, so hover still reaches the rest of the page.
  const catchers = new Map();
  const isFrame = (el) => el?.tagName === "IFRAME" || el?.tagName === "FRAME";

  function placeCatchers() {
    for (const frameEl of document.querySelectorAll("iframe, frame")) {
      let c = catchers.get(frameEl);
      if (!c) {
        c = document.createElement("div");
        c.className = "frame-catcher";
        c.addEventListener("mousemove", (e) => {
          if (!e.isTrusted || form) return;
          pointer = { x: e.clientX, y: e.clientY };
          if (target !== frameEl && !childTrail.length) {
            target = pointerTarget = frameEl;
            drawTarget();
          }
        });
        c.addEventListener("click", (e) => {
          if (!e.isTrusted || !picking || form) return;
          e.preventDefault();
          e.stopPropagation();
          if (target) pick(target);
        });
        catchers.set(frameEl, c);
        root.append(c);
      }
      const r = frameEl.getBoundingClientRect();
      Object.assign(c.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    }
  }

  function removeCatchers() {
    for (const c of catchers.values()) c.remove();
    catchers.clear();
  }

  const refreshCatchers = () => requestAnimationFrame(() => picking && placeCatchers());

  function onMove(e) {
    if (!picking || !e.isTrusted || form) return;
    pointer = { x: e.clientX, y: e.clientY };
    const el = document.elementFromPoint(e.clientX, e.clientY);
    // The whole page is never a useful target.
    if (!el || isOurs(el) || el === pointerTarget || el === document.documentElement || el === document.body) return;
    if (target && target.contains(el) && pointerTarget && target !== pointerTarget) return; // the selection holds until the pointer leaves it
    pointerTarget = el;
    target = el;
    childTrail.length = 0;
    drawTarget();
  }

  function swallow(e) {
    if (!picking || !e.isTrusted || isOurs(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function onClick(e) {
    if (!picking || !e.isTrusted || isOurs(e.target)) return;
    swallow(e);
    if (target && !form) pick(target);
  }

  function onKey(e) {
    if (!picking || !e.isTrusted) return;
    if (e.key === "Escape") {
      swallow(e);
      if (!form) stopPicking(true);
    } else if (e.key === "ArrowUp" && target?.parentElement && target.parentElement !== document.documentElement) {
      swallow(e);
      childTrail.push(target);
      target = target.parentElement;
      drawTarget();
    } else if (e.key === "ArrowDown" && target) {
      swallow(e);
      const down = childTrail.pop() ?? beneath(target);
      if (down) target = down;
      drawTarget();
    }
  }

  // The next element under the pointer, so a target covered by an invisible layer can still be reached.
  function beneath(el) {
    if (!pointer) return el.firstElementChild;
    const stack = document.elementsFromPoint(pointer.x, pointer.y).filter((x) => !isOurs(x));
    const i = stack.indexOf(el);
    return (i >= 0 ? stack[i + 1] : null) ?? el.firstElementChild;
  }

  function details(el) {
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    const r = el.getBoundingClientRect();
    const computed = getComputedStyle(el);
    const styles = {};
    for (const key of STYLE_KEYS) styles[key] = computed.getPropertyValue(key);
    let selector;
    try {
      selector = globalThis.feedbagFinder(el, { timeoutMs: 500 });
    } catch {
      selector = el.tagName.toLowerCase();
    }
    return {
      rect: { x: r.left, y: r.top, width: r.width, height: r.height },
      viewport: { width: innerWidth, height: innerHeight, device_pixel_ratio: devicePixelRatio },
      extends_past_window: r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight,
      url: location.href,
      element: {
        selector,
        tag: el.tagName.toLowerCase(),
        text: (el.innerText ?? el.textContent ?? "").trim().slice(0, 600),
        html_excerpt: el.outerHTML.slice(0, 4000),
        styles,
        embedded_frame: el.tagName === "IFRAME" || el.tagName === "FRAME",
      },
    };
  }

  async function pick(el) {
    if (capturing) return;
    capturing = true;
    const info = details(el);
    host.style.display = "none";
    // Two animation frames let the page repaint without Feedbag's overlay before the capture. A window the system
    // treats as hidden may not run frames at all, so the wait is capped rather than allowed to hang the pick.
    await Promise.race([
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      new Promise((r) => setTimeout(r, 150)),
    ]);
    let reply;
    try {
      reply = await chrome.runtime.sendMessage({ type: "feedbag/pick", ...info });
    } catch {
      reply = { ok: false };
    }
    show();
    capturing = false;
    if (!reply?.ok) return notice(reply?.error === "sending" ? "Wait for the send to finish, then pick again." : "Couldn't capture the screenshot. Pick the element again.");
    openForm(reply.token, info.rect);
  }

  function openForm(token, rect) {
    form = document.createElement("iframe");
    form.src = `${chrome.runtime.getURL("form.html")}#${token}`;
    const left = Math.min(Math.max(8, rect.x), innerWidth - 348);
    const below = rect.y + rect.height + 8;
    const top = below + 170 < innerHeight ? below : Math.max(8, rect.y - 178);
    Object.assign(form.style, { left: `${left}px`, top: `${top}px` });
    root.append(form);
    drawTarget();
    form.addEventListener("load", () => form?.focus());
  }

  function closeForm() {
    form?.remove();
    form = null;
    drawTarget();
  }

  function notice(text) {
    const div = document.createElement("div");
    div.className = "notice";
    div.textContent = text;
    root.append(div);
    setTimeout(() => div.remove(), 4000);
  }

  function addMarker(number, rect) {
    const div = document.createElement("div");
    div.className = "marker";
    div.textContent = String(number);
    Object.assign(div.style, { left: `${Math.max(0, rect.x - 11)}px`, top: `${Math.max(0, rect.y - 11)}px` });
    markers.append(div);
  }

  function startPicking() {
    if (picking) return;
    picking = true;
    show();
    // Started from the shortcut without moving the pointer: begin from whatever the page shows as hovered, so an
    // open hover menu can be picked.
    const hovered = [...document.querySelectorAll(":hover")].at(-1);
    if (hovered && hovered !== document.documentElement && hovered !== document.body) {
      target = pointerTarget = hovered;
      drawTarget();
    }
    addEventListener("mousemove", onMove, true);
    placeCatchers();
    addEventListener("scroll", refreshCatchers, true);
    addEventListener("resize", refreshCatchers);
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "auxclick", "dblclick", "contextmenu"]) addEventListener(type, swallow, true);
    addEventListener("click", onClick, true);
    addEventListener("keydown", onKey, true);
  }

  function stopPicking(tellBackground) {
    picking = false;
    target = pointerTarget = null;
    removeEventListener("mousemove", onMove, true);
    removeEventListener("scroll", refreshCatchers, true);
    removeEventListener("resize", refreshCatchers);
    removeCatchers();
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "auxclick", "dblclick", "contextmenu"]) removeEventListener(type, swallow, true);
    removeEventListener("click", onClick, true);
    removeEventListener("keydown", onKey, true);
    closeForm();
    markers.replaceChildren();
    host.remove();
    if (tellBackground) chrome.runtime.sendMessage({ type: "feedbag/picking-off" });
  }

  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (sender.id !== chrome.runtime.id) return;
    if (msg.type === "feedbag/start") startPicking();
    if (msg.type === "feedbag/stop") stopPicking(false);
    if (msg.type === "feedbag/close-form") closeForm();
    if (msg.type === "feedbag/marker") addMarker(msg.number, msg.rect);
    if (msg.type === "feedbag/clear-markers") markers.replaceChildren();
  });
})();
