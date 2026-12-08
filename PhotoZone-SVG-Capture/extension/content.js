/* Runs inside the page: picker, capture, hand-off to the studio. Injected on demand only. */
(() => {
  if (window.__pzscLoaded) return;
  window.__pzscLoaded = true;
  const api = globalThis.browser || globalThis.chrome, PZ = globalThis.PhotoZoneSvgCapture;
  let busy = false, cleanup = null;

  api.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== "pzsc:start") return;
    if (cleanup) cleanup(true);
    start(msg.mode, msg.settings || {});
  });

  function ui() {
    const host = document.createElement("div");
    host.setAttribute("data-pzsc", "");
    host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = '<style>*{box-sizing:border-box;font-family:Manrope,system-ui,-apple-system,"Segoe UI",sans-serif}.box{position:fixed;border:2px solid #2855a0;background:rgba(40,85,160,.12);border-radius:3px;pointer-events:none;display:none}.tag{position:fixed;background:#14181f;color:#fff;font-size:12px;font-weight:600;padding:4px 8px;border-radius:6px;pointer-events:none;display:none;white-space:nowrap}.bar{position:fixed;left:50%;top:14px;transform:translateX(-50%);background:#fff;color:#14181f;border:1px solid #d9dee6;border-radius:10px;padding:8px 14px;font-size:13px;font-weight:600;box-shadow:0 6px 20px rgba(0,0,0,.18);pointer-events:auto;display:flex;gap:12px;align-items:center}.bar span{font-weight:500;color:#586070}button{font:inherit;font-weight:600;font-size:12px;border:1px solid #c7ccd6;background:#fff;border-radius:7px;padding:4px 10px;cursor:pointer;color:#14181f}.dim{position:fixed;inset:0;background:rgba(10,16,32,.35);display:none}.busy{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);background:#fff;color:#14181f;border-radius:12px;padding:14px 20px;font-size:14px;font-weight:600;box-shadow:0 10px 30px rgba(0,0,0,.25);display:none}</style><div class="dim"></div><div class="box"></div><div class="tag"></div><div class="bar"></div><div class="busy"></div>';
    document.documentElement.appendChild(host);
    const q = (s) => root.querySelector(s);
    return { host, box: q(".box"), tag: q(".tag"), bar: q(".bar"), busy: q(".busy"), dim: q(".dim") };
  }

  function place(el, r) {
    el.style.display = "block";
    el.style.left = r.left + "px";
    el.style.top = r.top + "px";
    el.style.width = r.width + "px";
    el.style.height = r.height + "px";
  }
  const label = (e) => e.localName + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".") : "");

  async function start(mode, settings) {
    if (busy) return;
    const u = ui();
    const stop = (cancelled) => {
      document.removeEventListener("mousemove", move, true);
      document.removeEventListener("mousedown", down, true);
      document.removeEventListener("mouseup", up, true);
      document.removeEventListener("click", swallow, true);
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("scroll", reflow, true);
      if (!busy || cancelled) u.host.remove();
      cleanup = null;
    };
    cleanup = stop;
    let hover = null, stack = [], dragging = null;

    const finish = (target, extra) => {
      stop(false);
      return capture(target, mode, settings, u, extra);
    };
    const swallow = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    const pick = (x, y) => {
      let e = document.elementFromPoint(x, y);
      while (e && e.shadowRoot && e.shadowRoot.elementFromPoint) {
        const inner = e.shadowRoot.elementFromPoint(x, y);
        if (!inner || inner === e) break;
        e = inner;
      }
      return e && e !== document.documentElement ? e : document.body;
    };
    const show = () => {
      if (!hover) return;
      const r = hover.getBoundingClientRect();
      place(u.box, r);
      u.tag.textContent = label(hover) + "  " + Math.round(r.width) + " × " + Math.round(r.height);
      u.tag.style.display = "block";
      u.tag.style.left = Math.max(4, Math.min(r.left, innerWidth - 220)) + "px";
      u.tag.style.top = (r.top > 30 ? r.top - 28 : r.bottom + 6) + "px";
    };
    const reflow = () => mode === "element" && show();
    function move(e) {
      if (mode === "element") {
        hover = pick(e.clientX, e.clientY);
        stack = [];
        show();
      } else if (dragging) {
        const x = Math.min(dragging.x, e.clientX), y = Math.min(dragging.y, e.clientY);
        place(u.box, { left: x, top: y, width: Math.abs(e.clientX - dragging.x), height: Math.abs(e.clientY - dragging.y) });
        u.tag.style.display = "block";
        u.tag.textContent = Math.round(Math.abs(e.clientX - dragging.x)) + " × " + Math.round(Math.abs(e.clientY - dragging.y));
        u.tag.style.left = e.clientX + 12 + "px";
        u.tag.style.top = e.clientY + 12 + "px";
      }
    }
    function down(e) {
      swallow(e);
      if (mode === "region") dragging = { x: e.clientX, y: e.clientY };
    }
    function up(e) {
      swallow(e);
      if (mode === "element") {
        if (hover) finish(hover);
      } else if (dragging) {
        const x = Math.min(dragging.x, e.clientX), y = Math.min(dragging.y, e.clientY), w = Math.abs(e.clientX - dragging.x), h = Math.abs(e.clientY - dragging.y);
        dragging = null;
        if (w < 8 || h < 8) return;
        finish({ x, y, width: w, height: h });
      }
    }
    function key(e) {
      if (e.key === "Escape") {
        swallow(e);
        stop(true);
      } else if (mode === "element" && hover && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        swallow(e);
        if (e.key === "ArrowUp" && hover.parentElement && hover.parentElement !== document.documentElement) {
          stack.push(hover);
          hover = hover.parentElement;
        } else if (e.key === "ArrowDown" && stack.length) hover = stack.pop();
        show();
      } else if (e.key === "Enter" && mode === "element" && hover) {
        swallow(e);
        finish(hover);
      }
    }

    if (mode === "viewport" || mode === "page") {
      stop(false);
      return capture(mode, mode, settings, u);
    }
    u.bar.innerHTML = "";
    const t = document.createElement("div");
    t.textContent = mode === "element" ? "Click an element to capture it" : "Drag to select an area";
    const hint = document.createElement("span");
    hint.textContent = mode === "element" ? "Arrow up selects the parent · Esc cancels" : "Esc cancels";
    const b = document.createElement("button");
    b.textContent = "Cancel";
    b.onclick = () => stop(true);
    u.bar.append(t, hint, b);
    if (mode === "region") u.dim.style.display = "block";
    document.addEventListener("mousemove", move, true);
    document.addEventListener("mousedown", down, true);
    document.addEventListener("mouseup", up, true);
    document.addEventListener("click", swallow, true);
    document.addEventListener("keydown", key, true);
    document.addEventListener("scroll", reflow, true);
    host_cursor(true);
    const prev = stop;
    cleanup = (c) => (host_cursor(false), prev(c));
    function host_cursor(on) {
      document.documentElement.style.cursor = on ? (mode === "element" ? "pointer" : "crosshair") : "";
    }
  }

  async function capture(target, mode, settings, u) {
    busy = true;
    document.documentElement.style.cursor = "";
    u.dim.style.display = "none";
    u.box.style.display = u.tag.style.display = "none";
    u.bar.style.display = "none";
    u.busy.style.display = "block";
    u.busy.textContent = "Capturing…";
    try {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      u.host.style.visibility = "hidden";
      const opts = {
        images: settings.images, imageQuality: settings.imageQuality, imageMaxEdge: settings.imageMaxEdge, fonts: settings.fonts, mask: settings.mask,
        hideFixed: !!settings.hideFixed, exclude: settings.exclude || "", redact: settings.redact || "", pseudo: settings.pseudo !== false,
        fetchResource: (url) => api.runtime.sendMessage({ type: "pzsc:fetch", url }),
        onProgress: (p) => { u.busy.textContent = "Capturing " + (p.stage || "") + "…"; },
      };
      const r = await PZ.capture(target, opts);
      u.host.remove();
      const res = await api.runtime.sendMessage({
        type: "pzsc:result", svg: r.svg, width: r.width, height: r.height, warnings: r.warnings, stats: r.stats, mode,
        title: document.title || "", url: location.href, site: location.hostname.replace(/^www\./, "") || "page",
      });
      if (res && res.ok === false) throw new Error(res.error || "The capture could not be opened.");
    } catch (e) {
      u.host.remove();
      alert("PhotoZone SVG Capture: " + (e && e.message ? e.message : e));
    } finally {
      busy = false;
      cleanup = null;
    }
  }
})();
