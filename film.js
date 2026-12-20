// SOLENNE scroll film: pinned canvas, smoothstep scrub of four clips, 4K stills at the six holds,
// a code transition (dim to black, rise from black) between hold 4 and hold 5.
// Coordinates are in "1920 units": the 1920x1080 clip frame. Phones (portrait) use a camera that pans and zooms
// over a native crop so the bottle and the note sphere stay in frame.
(function () {
  const $ = (id) => document.getElementById(id);
  const H = document.documentElement;
  const film = document.querySelector(".film");
  const stage = $("stage"), cv = $("cv"), sv = $("still"), veil = $("veil"), mark = $("mark"), poster = $("poster");
  const stexts = $("stexts"), scrim = $("scrim"), loader = $("loader"), ldN = $("ldN"), ldBar = $("ldBar");
  const cx = cv.getContext("2d", { alpha: false }), sx = sv.getContext("2d", { alpha: false });
  const N = 121, LAST = N - 1;
  const HOLD = 22, DIM = 25, RISE = 25;   // short holds: most of the scroll is moving footage
  const AY = 0.42, BY = 510;                       // portrait: the bottle's centre (y=510) sits at 42% of the screen
  // portrait camera per hold: [centre x, half width] in 1920 units
  const CAM = { 1: [958, 340], 2: [800, 345], 3: [1110, 345], 4: [795, 345], 5: [960, 340], 6: [972, 520] };
  // landscape: zoom relative to "cover" per hold; the last hold pulls back so the split stone leaves room for the text
  // [zoom, pan as a fraction of the screen width]; the last hold pulls back and moves away from the text side
  const LAND = { 1: [1, 0], 2: [1, 0], 3: [1, 0], 4: [1, 0], 5: [1, 0], 6: [0.78, 0.12] };
  const camFor = (h) => (portrait ? CAM[h] : [LAND[h][0], LAND[h][1] * (H.dir === "rtl" ? -1 : 1)]);
  // note spheres at holds 2-4, measured on the 4K stills (1920 units)
  const SPH = { 2: { x: 600, y: 408, r: 90, side: "L" }, 3: { x: 1305, y: 386, r: 87, side: "R" }, 4: { x: 592, y: 296, r: 87, side: "L" } };
  // the frame shown under each hold's still
  const HOLDFRAME = { 1: [1, 0], 2: [1, LAST], 3: [2, LAST], 4: [3, LAST], 5: [4, 0], 6: [4, LAST] };

  let portrait = false, total = 520, segs = [], W = 0, Ht = 0, dpr = 1, sdpr = 1;
  let running = false, inited = false, last = {}, drawn = { k: 0, i: -1, kind: "" }, stillShown = 0, stillDrawn = "";
  const frames = {};   // kind -> k -> Image[]
  const stills = {};   // url -> Image
  // ---------- living loops: the scene keeps moving at every hold, also while the visitor rests ----------
  // L1-L6 are AI video loops of each hold's 4K still (each starts and ends on its still: petals, peel, sparks and shards drift).
  // Each plays muted in a hidden <video> and is drawn through the hold's own camera onto #loopcv, which fades in over the 4K still.
  const lv = document.createElement("canvas"); lv.id = "loopcv"; lv.setAttribute("aria-hidden", "true"); sv.after(lv);
  const lx = lv.getContext("2d", { alpha: false });
  const vbox = document.createElement("div"); vbox.setAttribute("aria-hidden", "true");
  vbox.style.cssText = "position:absolute;width:2px;height:2px;overflow:hidden;opacity:0;pointer-events:none;left:0;top:0";
  stage.appendChild(vbox);
  const loops = {};
  for (let h = 1; h <= 6; h++) {
    const v = document.createElement("video");
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = "none"; v.tabIndex = -1;
    v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
    vbox.appendChild(v); loops[h] = v;
  }
  let loopKind = "", loopHold = 0;
  const hero = { amt: 0, v: null, portrait: false };
  const loopUrl = (h) => `film/loop/${kind()}/L${h}.mp4?v=3`;
  function loopSrc(all) {
    const kd = kind();
    for (let h = 1; h <= 6; h++) {
      const v = loops[h];
      if (loopKind !== kd) { v.removeAttribute("src"); v._edges = null; }
      if ((h === 1 || all) && !v.getAttribute("src")) { v.preload = "auto"; v.src = loopUrl(h); v.load(); }
    }
    loopKind = kd;
  }
  let holdT0 = 0;
  function setLoop(h) {
    loopHold = h; holdT0 = performance.now();
    for (let j = 1; j <= 6; j++) {
      const v = loops[j];
      if (j === h && running) { if (!v.getAttribute("src")) { v.preload = "auto"; v.src = loopUrl(j); } const pr = v.play(); if (pr) pr.catch(() => {}); }
      else { clearTimeout(v.pt); v.pt = setTimeout(() => { if (loopHold !== j) v.pause(); }, 600); }
    }
    if (!h) lv.classList.remove("on");
  }
  const smooth = (t) => t * t * (3 - 2 * t);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function buildSegs() {
    portrait = matchMedia("(orientation: portrait)").matches;
    total = portrait ? 440 : 520;
    const C = (total - 6 * HOLD - DIM - RISE) / 4;
    const L = [
      { t: "hold", h: 1, len: HOLD }, { t: "clip", k: 1, a: 1, b: 2, len: C },
      { t: "hold", h: 2, len: HOLD }, { t: "clip", k: 2, a: 2, b: 3, len: C },
      { t: "hold", h: 3, len: HOLD }, { t: "clip", k: 3, a: 3, b: 4, len: C },
      { t: "hold", h: 4, len: HOLD }, { t: "dim", len: DIM }, { t: "rise", len: RISE },
      { t: "hold", h: 5, len: HOLD }, { t: "clip", k: 4, a: 5, b: 6, len: C },
      { t: "hold", h: 6, len: HOLD },
    ];
    let s = 0; L.forEach((g) => { g.start = s; s += g.len; });
    segs = L;
  }

  // ---------- loading ----------
  const kind = () => (portrait ? "m" : "d");
  const pad = (i) => String(i + 1).padStart(3, "0");
  function clipSet(kd, k) {
    frames[kd] = frames[kd] || {};
    if (!frames[kd][k]) frames[kd][k] = new Array(N).fill(null);
    return frames[kd][k];
  }
  function loadClip(kd, k, onEach) {
    const set = clipSet(kd, k);
    return new Promise((res) => {
      let next = 0, left = N, active = 0;
      const pump = () => {
        while (active < 8 && next < N) {
          const i = next++;
          if (set[i] && set[i].complete && set[i].naturalWidth) { left--; continue; }
          const im = new Image(); im.decoding = "async"; active++;
          const url = `film/k${k}/${kd}/${pad(i)}.webp`;
          let tries = 0;
          const done = () => { active--; left--; set[i] = im; onEach && onEach(N - left); dirty = true; if (left <= 0) res(); else pump(); };
          im.onload = done;
          // a CDN hiccup (503) gets two more tries before the frame is skipped; the engine then shows the nearest frame
          im.onerror = () => { if (++tries <= 2) setTimeout(() => { im.src = url + "?r=" + tries; }, 500 * tries); else done(); };
          im.src = url;
        }
        if (left <= 0) res();
      };
      pump();
    });
  }
  function stillUrl(h) {
    if (portrait) return `img/p${h}-m.webp`;
    const s = Math.max(W / 1920, Ht / 1080) * (window.devicePixelRatio || 1);
    return `img/p${h}-${s > 0.75 ? 3840 : 1920}.webp`;   // 4K master whenever the screen shows more than ~1440 px of it
  }
  function loadStill(url) {
    if (stills[url]) return stills[url].p;
    const im = new Image(); im.decoding = "async";
    im.p = new Promise((res) => { im.onload = () => { dirty = true; res(im); }; im.onerror = () => { setTimeout(() => { if (stills[url] === im) delete stills[url]; }, 800); res(null); }; });
    im.src = url; stills[url] = im;
    return im.p;
  }
  const ready = (im) => im && (im.tagName === "VIDEO" ? im.readyState >= 2 && im.videoWidth > 0 : im.complete && im.naturalWidth > 0);
  const nw = (im) => im.naturalWidth || im.videoWidth, nh = (im) => im.naturalHeight || im.videoHeight;

  async function preload() {
    const kd = kind();
    loader.classList.remove("done");
    await loadClip(kd, 1, (n) => { const p = Math.round((n / N) * 100); ldN.textContent = p; ldBar.style.transform = `scaleX(${p / 100})`; });
    loader.classList.add("done");
    for (let h = 1; h <= 6; h++) await loadStill(stillUrl(h));
    for (const k of [2, 3, 4]) await loadClip(kd, k);
  }

  // ---------- geometry ----------
  // image space: x0 = the image's left edge in 1920 units, u = image pixels per 1920 unit
  function space(url) {
    if (url.includes("/loop/m/")) return { x0: 340, u: 960 / 1240 };
    if (url.includes("/loop/d/")) return { x0: 0, u: 1 };
    if (url.includes("/m/")) return { x0: 340, u: 1 };
    if (url.includes("-m.webp")) return { x0: 340, u: 2 };
    if (url.includes("-3840")) return { x0: 0, u: 2 };
    return { x0: 0, u: 1 };
  }
  // view mapping for a canvas of w x h: X -> X*s + ox, Y -> Y*s + oy
  function view(w, h, cam) {
    if (!portrait) {
      const z = cam[0], s = Math.max(w / 1920, h / 1080) * z;
      const a = 0.5 + 0.5 * clamp((1 - z) / 0.2, 0, 1);   // zoomed out: the stone stays on its plinth at the bottom
      return { s, ox: (w - 1920 * s) / 2 + cam[1] * w, oy: (h - 1080 * s) * a };
    }
    // fit the camera's width, but never let the bottle (690 units tall) take more than 58% of the height (tablets)
    const s = Math.min(w / (2 * cam[1]), (h * 0.58) / 690);
    return { s, ox: w / 2 - cam[0] * s, oy: h * AY - BY * s };
  }
  function paint(ctx, im, url, w, h, cam) {
    if (!ready(im)) return false;
    const v = view(w, h, cam), sp = space(url);
    const dx = sp.x0 * v.s + v.ox, dw = (nw(im) / sp.u) * v.s, dh = (nh(im) / sp.u) * v.s, dy = v.oy;
    const gapT = dy > 0.5, gapB = dy + dh < h - 0.5, gapL = dx > 0.5, gapR = dx + dw < w - 0.5;
    if (gapT || gapB || gapL || gapR) {
      // letterbox: the frame's own edge colours, averaged into soft 32-step strips (no streaks), feathered into the photo
      const e = edges(im), x2 = dx + dw, y2 = dy + dh;
      ctx.fillStyle = "#0B0709"; ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
      if (gapT) { ctx.drawImage(e.t, dx, 0, dw, dy + 2); if (gapL) ctx.drawImage(e.t, 0, 0, 1, 1, 0, 0, dx + 2, dy + 2); if (gapR) ctx.drawImage(e.t, 31, 0, 1, 1, x2 - 2, 0, w - x2 + 2, dy + 2); }
      if (gapB) { ctx.drawImage(e.b, dx, y2 - 2, dw, h - y2 + 2); if (gapL) ctx.drawImage(e.b, 0, 0, 1, 1, 0, y2 - 2, dx + 2, h - y2 + 2); if (gapR) ctx.drawImage(e.b, 31, 0, 1, 1, x2 - 2, y2 - 2, w - x2 + 2, h - y2 + 2); }
      if (gapL) ctx.drawImage(e.l, 0, dy, dx + 2, dh);
      if (gapR) ctx.drawImage(e.r, x2 - 2, dy, w - x2 + 2, dh);
      ctx.drawImage(im, 0, 0, nw(im), nh(im), dx, dy, dw, dh);
      const steps = 32, FV = Math.min(110, dh * 0.14), FH = Math.min(140, dw * 0.12);
      for (let k = 0; k < steps; k++) {
        ctx.globalAlpha = Math.pow(1 - (k + 0.5) / steps, 1.6);
        const bv = FV / steps, bh = FH / steps;
        if (gapT) ctx.drawImage(e.t, dx, dy + k * bv, dw, bv + 0.6);
        if (gapB) ctx.drawImage(e.b, dx, y2 - (k + 1) * bv, dw, bv + 0.6);
        if (gapL) ctx.drawImage(e.l, dx + k * bh, dy, bh + 0.6, dh);
        if (gapR) ctx.drawImage(e.r, x2 - (k + 1) * bh, dy, bh + 0.6, dh);
      }
      ctx.globalAlpha = 1;
      // a quiet fall-off toward the screen edge
      if (gapT) { const g = ctx.createLinearGradient(0, 0, 0, dy); g.addColorStop(0, "rgba(8,5,7,.5)"); g.addColorStop(1, "rgba(8,5,7,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, w, dy); }
      if (gapB) { const g = ctx.createLinearGradient(0, y2, 0, h); g.addColorStop(0, "rgba(8,5,7,0)"); g.addColorStop(1, "rgba(8,5,7,.6)"); ctx.fillStyle = g; ctx.fillRect(0, y2, w, h - y2); }
      return true;
    }
    ctx.drawImage(im, 0, 0, nw(im), nh(im), dx, dy, dw, dh);
    return true;
  }

  // per image: soft edge strips. t/b = top/bottom edge, 32 samples across; l/r = left/right edge, 32 samples down
  function edges(im) {
    if (im._edges) return im._edges;
    const iw = nw(im), ih = nh(im), bw = Math.max(2, Math.round(ih * 0.012));
    const mk = (cw, chh, sx, sy, sw, sh) => {
      const c = document.createElement("canvas"); c.width = cw; c.height = chh;
      const g = c.getContext("2d"); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      g.drawImage(im, sx, sy, sw, sh, 0, 0, cw, chh); return c;
    };
    im._edges = { t: mk(32, 1, 0, 0, iw, bw), b: mk(32, 1, 0, ih - bw, iw, bw), l: mk(1, 32, 0, 0, bw, ih), r: mk(1, 32, iw - bw, 0, bw, ih) };
    return im._edges;
  }

  function resize() {
    buildSegs();
    W = stage.clientWidth; Ht = stage.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    sdpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(W * dpr); cv.height = Math.round(Ht * dpr);
    sv.width = Math.round(W * sdpr); sv.height = Math.round(Ht * sdpr);
    lv.width = Math.round(W * dpr); lv.height = Math.round(Ht * dpr);
    drawn = { k: 0, i: -1, kind: "" }; stillDrawn = ""; last = {}; dirty = true;
    placeLabels();
  }

  // ---------- state ----------
  function progress() {
    const r = film.getBoundingClientRect();
    const scrollable = film.offsetHeight - stage.clientHeight;
    return clamp(-r.top / Math.max(1, scrollable), 0, 1) * total;
  }
  function stateAt(p) {
    let g = segs[segs.length - 1];
    for (const s of segs) { if (p < s.start + s.len) { g = s; break; } }
    const t = clamp((p - g.start) / g.len, 0, 1);
    const st = { hold: 0, still: 0, veil: 0, k: 1, i: 0, cam: camFor(1), mark: 0, active: 1 };
    if (g.t === "hold") {
      st.hold = g.h; st.still = g.h; [st.k, st.i] = HOLDFRAME[g.h]; st.cam = camFor(g.h);
    } else if (g.t === "clip") {
      const e = smooth(t), A = camFor(g.a), B = camFor(g.b);
      st.k = g.k; st.i = Math.round(e * LAST);
      st.cam = [lerp(A[0], B[0], e), lerp(A[1], B[1], e)];
    } else if (g.t === "dim") {
      st.still = 4; [st.k, st.i] = HOLDFRAME[4]; st.cam = camFor(4); st.veil = smooth(t);
    } else {
      st.still = 5; [st.k, st.i] = HOLDFRAME[5]; st.cam = camFor(5); st.veil = 1 - smooth(t);
    }
    // wordmark: full through hold 2, fades during the second clip, gone from hold 3
    const k2 = segs[3];
    st.mark = p < k2.start ? 1 : p >= k2.start + k2.len ? 0 : 1 - smooth((p - k2.start) / k2.len);
    // active dot = the last hold reached
    segs.forEach((s) => { if (s.t === "hold" && p >= s.start - 0.01) st.active = s.h; });
    if (g.t === "clip") st.active = g.a;
    return st;
  }

  function nearestReady(set, i) {
    if (!set) return -1;
    for (let d = 0; d < N; d++) {
      if (i - d >= 0 && ready(set[i - d])) return i - d;
      if (i + d < N && ready(set[i + d])) return i + d;
    }
    return -1;
  }

  let dirty = true, lastP = -1, sp = -1, tPrev = 0;
  function frame(now) {
    if (!running) return;
    // time-based glide toward the scroll target: a wheel notch becomes a short ease at any frame rate; a jump lands at once
    const target = progress(), dt = Math.min(0.1, tPrev ? (now - tPrev) / 1000 : 1 / 60); tPrev = now;
    if (sp < 0 || Math.abs(target - sp) > total * 0.2) sp = target;
    sp += (target - sp) * (1 - Math.exp(-dt / 0.12));
    if (Math.abs(target - sp) < 0.02) sp = target;
    const p = sp;
    if (p !== lastP || dirty || loopHold) { lastP = p; update(stateAt(p)); dirty = false; }
    requestAnimationFrame(frame);
  }

  function update(st) {
    const kd = kind();
    // video frame (draw only when the index, the camera or the set changes)
    const set = frames[kd] && frames[kd][st.k];
    const idx = nearestReady(set, st.i);
    const camKey = st.cam[0].toFixed(3) + "," + st.cam[1].toFixed(3);
    if (idx >= 0 && (drawn.k !== st.k || drawn.i !== idx || drawn.kind !== kd || drawn.cam !== camKey)) {
      const url = `film/k${st.k}/${kd}/x`;
      if (paint(cx, set[idx], url, cv.width, cv.height, st.cam)) { drawn = { k: st.k, i: idx, kind: kd, cam: camKey }; poster.classList.add("gone"); }
    }
    // 4K still at the holds (and through the black transition)
    if (st.still) {
      let url = stillUrl(st.still), im = stills[url];
      if (!ready(im)) { loadStill(url); }
      const key = url + "|" + camKey;
      if (ready(im) && stillDrawn !== key) { paint(sx, im, url, sv.width, sv.height, st.cam); stillDrawn = key; }
      // before p5 has loaded, the rise uses k4's first frame, which is the same picture
      if (!ready(im) && st.still === 5 && frames[kd] && frames[kd][4] && ready(frames[kd][4][0])) {
        const k = "k4f0|" + camKey;
        if (stillDrawn !== k) { paint(sx, frames[kd][4][0], `film/k4/${kd}/x`, sv.width, sv.height, st.cam); stillDrawn = k; }
      }
      // show the still only when it holds THIS hold's picture through THIS camera; a stale still (the previous hold's,
      // while this one is still loading) sat offset over the clip frame and read as a ghosted double bottle
      const show = stillDrawn === key || stillDrawn === "k4f0|" + camKey;
      sv.classList.toggle("on", show);
    } else {
      sv.classList.remove("on");
    }
    // the living loop of this hold, drawn every frame through the same camera
    if (st.hold !== loopHold) setLoop(st.hold);
    // the gold dust (dust.js) needs the hero bottle's screen mapping and how much of hold 1 is showing
    { const c1 = segs[1], p = sp < 0 ? 0 : sp;
      hero.amt = p <= c1.start ? 1 : 1 - smooth(clamp((p - c1.start) / (c1.len * 0.22), 0, 1));
      const bz = st.hold === 1 ? 1 + 0.04 * (1 - Math.cos(((performance.now() - holdT0) / 8000) * 2 * Math.PI)) / 2 : 1;
      const cam = portrait ? [st.cam[0], st.cam[1] / bz] : [st.cam[0] * bz, st.cam[1]];
      hero.v = view(W, Ht, cam); hero.portrait = portrait; }
    if (st.hold) {
      const v = loops[st.hold];
      if (ready(v) && !v.paused && v.currentTime > 0.05) {
        // plus a breathing push (0 → 4% → 0 over 8 s, starting at 0 so the fade from the still never jumps)
        const bz = 1 + 0.04 * (1 - Math.cos(((performance.now() - holdT0) / 8000) * 2 * Math.PI)) / 2;
        const cam = portrait ? [st.cam[0], st.cam[1] / bz] : [st.cam[0] * bz, st.cam[1]];
        paint(lx, v, loopUrl(st.hold), lv.width, lv.height, cam); lv.classList.add("on");
      }
    }
    veil.style.opacity = st.veil.toFixed(3);
    mark.style.opacity = (st.mark * 0.6).toFixed(3);   // soft-light layer: reads, never competes
    // stage text + note label: only while a hold is on screen
    if (last.hold !== st.hold) {
      stexts.querySelectorAll(".stext").forEach((el) => el.classList.toggle("on", +el.dataset.h === st.hold));
      document.querySelectorAll(".nlabel").forEach((el) => el.classList.toggle("on", +el.dataset.h === st.hold));
      const side = textSide(st.hold);
      stexts.dataset.side = side; scrim.dataset.side = side;
      scrim.classList.toggle("on", st.hold > 0);
    }
    if (last.active !== st.active) {
      document.querySelectorAll("#dots button").forEach((b) => {
        if (+b.dataset.h === st.active) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
      });
    }
    last = st;
  }

  // the stage headline sits on the side opposite the sphere; otherwise on the inline-start side
  function textSide(h) {
    if (SPH[h]) return SPH[h].side === "L" ? "R" : "L";
    return H.dir === "rtl" ? "R" : "L";
  }

  function placeLabels() {
    document.querySelectorAll(".nlabel").forEach((el) => {
      const h = +el.dataset.h, s = SPH[h], v = view(W, Ht, camFor(h));
      const px = s.x * v.s + v.ox, py = s.y * v.s + v.oy, pr = s.r * v.s;
      el.classList.remove("L", "R", "V");
      el.style.left = el.style.right = el.style.top = el.style.bottom = "";
      if (!portrait) {
        el.classList.add(s.side);
        el.style.top = py + "px";
        if (s.side === "L") el.style.right = (W - (px - pr - 6)) + "px";
        else el.style.left = (px + pr + 6) + "px";
      } else {
        el.classList.add("V");
        el.style.bottom = (Ht - (py - pr - 4)) + "px";
        const w = el.offsetWidth, left = clamp(px - w / 2, 14, W - w - 14);
        el.style.left = left + "px";
        el.style.setProperty("--lx", (px - left) + "px");
      }
    });
  }

  // ---------- dots ----------
  function buildDots() {
    const ol = document.querySelector("#dots ol");
    ol.innerHTML = "";
    for (let h = 1; h <= 6; h++) {
      const li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.dataset.h = h;
      b.setAttribute("aria-label", window.I18N.t("stageGo", { n: h }));
      b.onclick = () => goHold(h);
      li.appendChild(b); ol.appendChild(li);
    }
  }
  function goHold(h) {
    const g = segs.find((s) => s.t === "hold" && s.h === h);
    const scrollable = film.offsetHeight - stage.clientHeight;
    const top = film.getBoundingClientRect().top + window.scrollY + ((g.start + g.len * 0.5) / total) * scrollable;
    window.scrollTo({ top, behavior: "smooth" });
  }

  let rz = 0;
  function onResize() { clearTimeout(rz); rz = setTimeout(() => { const was = portrait; resize(); if (was !== portrait) { loopHold = -1; loopSrc(document.readyState === "complete"); preload(); } }, 120); }

  function start() {
    if (H.dataset.motion === "off") return;
    if (!inited) {
      inited = true;
      buildDots(); resize();
      // frames start after the page's load event, so they never hold back first paint, the poster or onload
      loopSrc(false);   // the hero loop starts at once: the page is already moving when it opens
      const later = () => { preload(); setTimeout(() => loopSrc(true), 300); };
      if (document.readyState === "complete") later(); else window.addEventListener("load", later, { once: true });
      window.addEventListener("resize", onResize);
    }
    if (!running) { running = true; dirty = true; sp = -1; tPrev = 0; loopHold = -1; requestAnimationFrame(frame); }
  }
  function stop() { running = false; loopHold = 0; for (let h = 1; h <= 6; h++) loops[h].pause(); lv.classList.remove("on"); }

  window.SolenneFilm = { start, stop, goHold, loop: (h) => { const v = loops[h]; return { on: lv.classList.contains("on") && loopHold === h, t: v.currentTime, paused: v.paused, rs: v.readyState }; }, get segs() { return segs; }, get hero() { return running ? hero : null; }, get total() { return total; }, stateAt };
})();
