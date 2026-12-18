(() => {
  const L = CardLibrary,
    root = new URL("../", document.currentScript.src).href,
    R = CardRender(root),
    $ = (id) => document.getElementById("cg-" + id),
    dialog = $("preview"),
    key = "pz.business-card.v1.stars";
  const params = new URLSearchParams(location.search),
    per = 300,
    grid = $("grid");
  let stars = [],
    only = false,
    query = params.get("q") || "",
    page = Math.max(1, parseInt(params.get("page")) || 1),
    seed = crypto.getRandomValues(new Uint32Array(1))[0],
    results,
    current = 0,
    side = 0,
    model = null,
    timeout,
    aiRev = 0;
  try {
    stars = JSON.parse(localStorage.getItem(key) || "[]").filter(
      (i) => Number.isInteger(i) && i >= 0 && i < L.count,
    );
  } catch {}
  for (const [i, list] of L.options.entries()) list.forEach((v, j) => $("f" + i).add(new Option(v, j)));
  for (const [k, [w, h]] of Object.entries(L.sizes))
    $("size").add(new Option(k === "US / Canada" ? "US & Canada" : k, k));
  $("search").value = query;
  const dimensions = () => L.sizes[$("size").value];
  function updateLink(id) {
    const url = new URL($("editor").href);
    url.searchParams.set("design", id + 1);
    url.searchParams.set("size", $("size").value);
    return url.href;
  }
  function starText() {
    return stars.includes(current) ? "★ Saved" : "☆ Save template";
  }
  async function draw(el, id, back = 0, full = false) {
    try {
      const doc = L.template(id, ...dimensions());
      const view = await R.scene(doc, back, L.sample(id), full ? false : "thumb");
      if (el.isConnected && el.dataset.token === `${id}-${back}`) el.innerHTML = R.svg(view);
    } catch (err) {
      el.textContent = "Preview unavailable";
      console.warn(err);
    }
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target: el, isIntersecting } of entries) {
        if (!isIntersecting) {
          el.innerHTML = "";
          delete el.dataset.token;
          continue;
        }
        const id = +el.dataset.id;
        el.dataset.token = id + "-0";
        draw(el, id);
      }
    },
    { rootMargin: "280px" },
  );
  function tiles(parent, ids) {
    parent.querySelectorAll(".cg-paper").forEach((e) => observer.unobserve(e));
    const fragment = document.createDocumentFragment();
    for (const id of ids) {
      const info = L.info(id),
        b = document.createElement("button");
      b.type = "button";
      b.dataset.open = id;
      b.setAttribute(
        "aria-label",
        [info.title, info.sub, info.photo ? L.sample(id).name : "Without photo", "#" + (id + 1)].join(", "),
      );
      b.className = "cg-tile";
      const dims = dimensions();
      b.innerHTML = `<span class="cg-paper" data-id="${id}" style="aspect-ratio:${dims[0]}/${dims[1]}"></span><span class="cg-caption"><b>${R.esc(info.title)}</b><small>${R.esc(info.sub)}</small></span>`;
      fragment.append(b);
      observer.observe(b.firstElementChild);
    }
    parent.replaceChildren(fragment);
  }
  function populate(rebuild = true) {
    clearTimeout(timeout);
    if (rebuild) {
      const filters = L.options.map((_, i) => +$("f" + i).value);
      results = L.sequence({
        q: model ? "" : query,
        rank: model,
        kind: $("kind").value,
        filters,
        seed,
        stars: only ? stars : null,
      });
    }
    const pages = Math.max(1, Math.ceil(results.count / per));
    page = Math.min(page, pages);
    const start = (page - 1) * per;
    $("count").textContent = results.count
      ? `${(start + 1).toLocaleString("en-US")}–${Math.min(start + per, results.count).toLocaleString("en-US")} of ${results.count.toLocaleString("en-US")}`
      : "No designs found. Try fewer filters.";
    $("page").value = page;
    $("page").max = pages;
    $("total").textContent = " / " + pages.toLocaleString("en-US");
    document.querySelectorAll("[data-step]").forEach((b) => {
      b.disabled = +b.dataset.step < 0 ? page === 1 : page === pages;
    });
    tiles(
      grid,
      Array.from({ length: Math.min(per, results.count - start) }, (_, j) => results.at(start + j)),
    );
  }
  function resetModel() {
    aiRev++;
    model = null;
    $("model").textContent = "AI search · 90 MB";
    $("status").textContent = "";
  }
  function restart() {
    resetModel();
    page = 1;
    query = $("search").value;
    clearTimeout(timeout);
    timeout = setTimeout(populate, 120);
  }
  function preview(id, more = true) {
    current = id;
    const t = L.info(id),
      dims = dimensions();
    $("name").textContent = t.title;
    $("desc").textContent = t.sub;
    $("stats").textContent = `#${id + 1} · ${dims.join(" × ")} mm · Front & back`;
    $("star").textContent = starText();
    $("open").href = updateLink(id);
    $("open").textContent = "Use this template ↗";
    $("face").textContent = side ? "View front" : "View back";
    const el = $("hero");
    el.style.aspectRatio = dims.join("/");
    el.dataset.token = id + "-" + side;
    el.replaceChildren();
    draw(el, id, side, true);
    if (more) {
      const [l, m, p, s] = L.tuple(id),
        near = [];
      for (let n = 1; n <= 40; n++) {
        if (id < 500000) near.push(L.encode(l, (m + Math.floor(n / 8)) % 25, (p + n * 7) % 40, s));
        else
          near.push(
            L.index(
              n % 3 === 0 ? (l < 16 ? (l + n) % 16 : (l < 20 ? 16 : 20) + ((l + n) % 4)) : l,
              (m + n * 7) % 30,
              (p + Math.floor(n / 5) * 17) % 100,
              s,
            ),
          );
      }
      tiles($("more"), near);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
    }
  }
  $("model").onclick = async () => {
    const prompt = $("search").value;
    if (!prompt.trim()) {
      $("status").textContent = "Enter a style, profession or description first.";
      return;
    }
    const r = ++aiRev;
    $("model").disabled = true;
    try {
      const ranks = await cardSearch(root, prompt, (t) => {
        if (r === aiRev) $("status").textContent = t;
      });
      if (r !== aiRev) return;
      page = 1;
      model = ranks;
      populate();
      $("status").textContent = "Ranked on your device. Edit the search to return to keywords.";
    } catch (e) {
      $("status").textContent = e.message;
    } finally {
      $("model").disabled = false;
    }
  };
  $("star").onclick = () => {
    stars = stars.includes(current) ? stars.filter((i) => i !== current) : [current, ...stars];
    try {
      localStorage.setItem(key, JSON.stringify(stars));
    } catch {
      $("status").textContent = "Favorites available for this session only.";
    }
    $("star").textContent = starText();
    if (only) populate();
  };
  $("share").onclick = async () => {
    try {
      await navigator.clipboard.writeText(updateLink(current));
      $("share").textContent = "Copied";
    } catch {
      $("share").textContent = "Copy the editor link above";
    }
  };
  $("face").onclick = () => {
    side = 1 - side;
    preview(current, false);
  };
  $("close").onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        dialog.close();
    }
  };
  document.querySelector(".cg").addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    if (button.dataset.open) {
      side = 0;
      $("share").textContent = "Copy link";
      preview(+button.dataset.open);
    }
    if (button.dataset.step) {
      page += +button.dataset.step;
      populate(false);
      $("results").scrollIntoView();
    }
  });
  $("page").onchange = () => {
    page = Math.max(1, Math.floor(+$("page").value) || 1);
    populate(false);
  };
  $("search").oninput = restart;
  for (const id of ["kind", "size", "f0", "f1", "f2", "f3"]) $(id).onchange = restart;
  $("shuffle").onclick = () => {
    seed = crypto.getRandomValues(new Uint32Array(1))[0];
    restart();
  };
  $("saved").onclick = () => {
    only = !only;
    $("saved").setAttribute("aria-pressed", only);
    page = 1;
    populate();
  };
  $("filterButton").onclick = () => {
    const el = $("refine");
    el.classList.toggle("shown");
    $("filterButton").setAttribute("aria-expanded", el.classList.contains("shown"));
  };
  $("reset").onclick = () => {
    $("search").value = "";
    only = false;
    $("saved").setAttribute("aria-pressed", "false");
    for (const id of ["kind", "size", "f0", "f1", "f2", "f3"]) $(id).selectedIndex = 0;
    restart();
  };
  addEventListener("storage", (e) => {
    if (e.key === key) {
      try {
        stars = JSON.parse(e.newValue || "[]").filter((i) => Number.isInteger(i) && i >= 0 && i < L.count);
        if (only) populate();
      } catch {}
    }
  });
  populate();
})();
