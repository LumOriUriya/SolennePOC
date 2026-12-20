// SOLENNE wall of niches + the grain-dissolve transition into it.
// The wall is one "rig" laid out in fixed units (niches 300 x 500) and moved by a single CSS transform: overview = fit
// (desktop) or one niche centred (phone, swipe to move); choosing a niche eases the camera into it, the rest dim.
(function () {
  const $ = (id) => document.getElementById(id);
  const H = document.documentElement, t = window.I18N.t;
  const wall = $("wall"), box = $("wBox"), rig = $("wRig"), row = $("wRow"), det = $("wDetail");
  if (!wall) return;
  const items = [...row.querySelectorAll(".niche")], btns = items.map((li) => li.querySelector(".n-btn"));
  const N = items.length, NW = 300, NH = 500, GAP = 44, SIDE = 70, TOP = 90, BOT = 170;
  const RW = SIDE * 2 + N * NW + (N - 1) * GAP, RH = TOP + NH + BOT;
  const rtl = H.dir === "rtl";
  let cur = 0, open = -1, phone = false, bw = 0, bh = 0;

  // lay the niches out (niche 1 on the inline-start side)
  rig.style.width = RW + "px"; rig.style.height = RH + "px";
  items.forEach((li, i) => {
    const k = rtl ? N - 1 - i : i;
    li.style.left = SIDE + k * (NW + GAP) + "px"; li.style.top = TOP + "px";
  });
  const nx = (i) => SIDE + (rtl ? N - 1 - i : i) * (NW + GAP) + NW / 2;   // niche centre in rig units
  const ny = TOP + NH / 2;

  function place(anim) {
    bw = box.clientWidth; bh = box.clientHeight; phone = bw < 700;
    let s, tx, ty;
    if (open < 0) {
      if (!phone) { s = Math.min(bw / RW, bh / RH); tx = (bw - RW * s) / 2; ty = (bh - RH * s) / 2; }
      else { s = (bh * 0.48) / NH; tx = bw / 2 - nx(cur) * s; ty = bh * 0.44 - ny * s; }
    } else if (!phone) {
      s = (bh * 0.9) / NH;
      const fx = rtl ? 0.34 : 0.66;
      tx = bw * fx - nx(open) * s; ty = bh * 0.5 - ny * s;
    } else {
      s = Math.min((bw * 0.84) / NW, (bh * 0.58) / NH);
      tx = bw / 2 - nx(open) * s; ty = 78 - TOP * s;   // the arch just under the fixed header, the copy below
    }
    rig.classList.toggle("anim", !!anim);
    rig.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${s.toFixed(4)})`;
    rig.dataset.s = s;
  }

  function rowsHTML(i) {
    const dl = $("wdRows"); dl.innerHTML = "";
    t(`w${i + 1}_r`).split(";").forEach((r) => {
      const [k, v] = r.split("|");
      const d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = k; dd.textContent = v; d.append(dt, dd); dl.appendChild(d);
    });
  }
  function fill(i) {
    $("wdOf").textContent = t("wall_of", { n: i + 1 });
    $("wdName").innerHTML = t(`w${i + 1}_n`);   // trusted string from i18n.js (bdi for the brand name)
    $("wdLine").textContent = t(`w${i + 1}_l`);
    rowsHTML(i);
  }

  function openNiche(i, focus) {
    const was = open; open = i; cur = i;
    items.forEach((li, j) => { li.classList.toggle("sel", j === i); btns[j].setAttribute("aria-expanded", String(j === i)); });
    wall.classList.add("zoomed");
    if (was >= 0) { det.classList.add("swap"); setTimeout(() => { fill(i); det.classList.remove("swap"); }, 260); }
    else fill(i);
    det.inert = false; row.inert = true;
    place(true);
    if (phone && was < 0) {
      // the whole box on screen: its bottom on the screen's bottom, the arch under the header
      const r = box.getBoundingClientRect(), y = window.scrollY + r.bottom - window.innerHeight;
      if (Math.abs(r.bottom - window.innerHeight) > 4) window.scrollTo({ top: y, behavior: H.dataset.motion === "on" ? "smooth" : "auto" });
    }
    if (focus) setTimeout(() => $("wdName").focus({ preventScroll: true }), was >= 0 ? 280 : 60);
  }
  function close() {
    if (open < 0) return;
    const i = open; open = -1;
    items.forEach((li, j) => { li.classList.remove("sel"); btns[j].setAttribute("aria-expanded", "false"); });
    wall.classList.remove("zoomed");
    det.inert = true; row.inert = false;
    place(true);
    btns[i].focus({ preventScroll: true });
  }
  btns.forEach((b, i) => {
    b.addEventListener("click", () => { if (moved) return; openNiche(i, true); });
    b.addEventListener("focus", () => { if (phone && open < 0 && cur !== i) { cur = i; place(true); } });
  });
  $("wdBack").addEventListener("click", close);
  $("wdPrev").addEventListener("click", () => openNiche((open - 1 + N) % N, false));
  $("wdNext").addEventListener("click", () => openNiche((open + 1) % N, false));
  wall.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && open >= 0) { e.preventDefault(); close(); }
  });

  // phone: swipe the row (pointer drag), snaps to the nearest niche
  let dragX = null, dragT0 = 0, base = 0, moved = false;
  box.addEventListener("pointerdown", (e) => {
    if (!phone || open >= 0 || e.button) return;
    dragX = e.clientX; moved = false; dragT0 = performance.now();
    base = parseFloat(rig.style.transform.match(/translate\(([-\d.]+)px/)[1]);
  });
  box.addEventListener("pointermove", (e) => {
    if (dragX == null) return;
    const dx = e.clientX - dragX;
    if (Math.abs(dx) > 8) moved = true;
    if (!moved) return;
    rig.classList.remove("anim");
    rig.style.transform = rig.style.transform.replace(/translate\([-\d.]+px/, `translate(${base + dx}px`);
  });
  const end = (e) => {
    if (dragX == null) return;
    const dx = e.clientX - dragX, v = dx / Math.max(1, performance.now() - dragT0);
    dragX = null;
    if (moved) {
      const s = +rig.dataset.s, step = (NW + GAP) * s;
      let k = Math.round(-dx / step); if (k === 0 && Math.abs(v) > 0.35) k = v < 0 ? 1 : -1;
      if (rtl) k = -k;
      cur = Math.max(0, Math.min(N - 1, cur + k));
      place(true);
      setTimeout(() => { moved = false; }, 50);
    }
  };
  box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);

  let rz = 0;
  window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => place(false), 80); });
  place(false);
  window.SolenneWall = { open: (i) => openNiche(i, true), close, get state() { return { open, cur, phone, s: +rig.dataset.s }; } };

  // ---------- grain dissolve: the notes picture breaks into gold grain, then into the wall's dark, as the wall arrives ----------
  const gc = $("grain"), gx = gc.getContext("2d");
  const CELL = 3;
  let gw = 0, gh = 0, noise = null, img = null, lastP = -1;
  function gsize() {
    gw = Math.ceil(window.innerWidth / CELL); gh = Math.ceil((window.innerHeight * 0.7) / CELL);
    gc.width = gw; gc.height = gh; img = gx.createImageData(gw, gh);
    noise = new Float32Array(gw * gh);
    // value noise (two octaves) + fine grain, so the dissolve breaks in clumps with a grainy edge
    const r = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const vn = (x, y, f) => {
      const X = x / f, Y = y / f, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = r(x0, y0), b = r(x0 + 1, y0), c = r(x0, y0 + 1), d = r(x0 + 1, y0 + 1);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++)
      noise[y * gw + x] = vn(x, y, 14) * 0.55 + vn(x + 99, y + 37, 5) * 0.25 + r(x, y) * 0.2;
    lastP = -1;
  }
  gsize();
  window.addEventListener("resize", () => { gsize(); grain(); });
  function grain() {
    if (H.dataset.motion !== "on") return;
    const top = wall.getBoundingClientRect().top, vh = window.innerHeight;
    const p = Math.max(0, Math.min(1, (0.6 - top / vh) / 0.55));
    if (Math.abs(p - lastP) < 0.002) return;
    lastP = p;
    const d = img.data, P = p * 1.12;
    for (let y = 0; y < gh; y++) {
      const fromEdge = 1 - y / (gh - 1);              // 0 at the boundary, 1 at the top of the band
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x, v = fromEdge * 0.62 + noise[i] * 0.38;
        const k = (P - v) / 0.09, o = i * 4;           // k: <0 untouched, 0..1 gold ember, >1 dissolved
        if (k <= 0) { d[o + 3] = 0; continue; }
        if (k >= 1) { d[o] = 15; d[o + 1] = 9; d[o + 2] = 12; d[o + 3] = 255; continue; }
        const e = 1 - k;                                // ember fades into the wall colour
        d[o] = 15 + (226 - 15) * e; d[o + 1] = 9 + (178 - 9) * e; d[o + 2] = 12 + (104 - 12) * e; d[o + 3] = 120 + 135 * k;
      }
    }
    gx.putImageData(img, 0, 0);
  }
  window.addEventListener("scroll", grain, { passive: true });
  grain();
})();
