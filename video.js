// SOLENNE film: six scenes, one screen each, each a plain looping video of its hold (L1-L6, AI video loops of the 4K stills).
// Nothing follows the scroll. The hero autoplays; the others start loading one screen ahead and play only while on screen.
// Coordinates for the note labels and the gold dust are in "1920 units" (the 1920x1080 clip frame).
(function () {
  const $ = (id) => document.getElementById(id);
  const H = document.documentElement;
  const film = document.querySelector(".film");
  const scenes = [...film.querySelectorAll(".scene")];
  const vids = scenes.map((s) => s.querySelector("video.vid")), heroV = vids[0];
  const motionOn = () => H.dataset.motion !== "off";
  // play only once the browser has enough data, so a video that is still loading never shows as a stall
  const play = (v) => {
    if (v.readyState >= 3) { const p = v.play(); if (p && p.catch) p.catch(() => {}); return; }
    if (v._wantPlay) return;
    v._wantPlay = true;
    v.addEventListener("canplay", () => { v._wantPlay = false; if (motionOn() && seen.has(v)) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } }, { once: true });
  };
  const portraitQ = matchMedia("(orientation: portrait)");

  // note spheres at holds 2-4, measured on the 4K stills (1920 units)
  const SPH = { 2: { x: 600, y: 408, r: 90, side: "L" }, 3: { x: 1305, y: 386, r: 87, side: "R" }, 4: { x: 592, y: 296, r: 87, side: "L" } };
  // the stage headline sits on the side opposite the sphere; otherwise on the inline-start side
  const textSide = (h) => (SPH[h] ? (SPH[h].side === "L" ? "R" : "L") : H.dir === "rtl" ? "R" : "L");

  // the screen mapping of a scene's video box: X -> X*s + ox, Y -> Y*s + oy (relative to the scene)
  function view(i) {
    const sc = scenes[i], v = vids[i], r = v.getBoundingClientRect(), b = sc.getBoundingClientRect();
    const portrait = portraitQ.matches, x0 = portrait ? 340 : 0, uw = portrait ? 1240 : 1920;
    const s = r.width / uw;
    return { s, ox: r.left - b.left - x0 * s, oy: r.top - b.top };
  }

  function placeLabels() {
    const portrait = portraitQ.matches, W = film.clientWidth;
    scenes.forEach((sc, i) => {
      const h = +sc.dataset.h, side = textSide(h);
      sc.querySelector(".stexts").dataset.side = side;
      sc.querySelector(".scrim").dataset.side = side;
      const el = sc.querySelector(".nlabel"); if (!el) return;
      const s = SPH[h], v = view(i), Ht = sc.clientHeight;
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
        const w = el.offsetWidth, left = Math.max(14, Math.min(W - w - 14, px - w / 2));
        el.style.left = left + "px";
        el.style.setProperty("--lx", (px - left) + "px");
      }
    });
  }

  // ---------- dots: jump to a scene; the current one is marked ----------
  const ol = document.querySelector("#dots ol");
  for (let h = 1; h <= 6; h++) {
    const li = document.createElement("li"), b = document.createElement("button");
    b.type = "button"; b.dataset.h = h;
    b.setAttribute("aria-label", window.I18N.t("stageGo", { n: h }));
    b.onclick = () => window.scrollTo({ top: scenes[h - 1].getBoundingClientRect().top + window.scrollY, behavior: motionOn() ? "smooth" : "auto" });
    li.appendChild(b); ol.appendChild(li);
  }
  function current(h) {
    ol.querySelectorAll("button").forEach((b) => { if (+b.dataset.h === h) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
  }
  current(1);
  const mid = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) current(+e.target.dataset.h); }), { rootMargin: "-50% 0px -50% 0px" });
  scenes.forEach((s) => mid.observe(s));

  // ---------- loader: counts while the hero loop buffers, gone once it plays ----------
  const loader = $("loader"), ldN = $("ldN"), ldBar = $("ldBar");
  heroV.addEventListener("progress", () => {
    if (loader.classList.contains("done")) return;
    let p = 0; try { if (heroV.buffered.length) p = Math.min(100, Math.round((heroV.buffered.end(0) / 2) * 100)); } catch (e) {}
    ldN.textContent = p; ldBar.style.transform = `scaleX(${p / 100})`;
  });
  heroV.addEventListener("playing", () => { ldN.textContent = 100; ldBar.style.transform = "scaleX(1)"; loader.classList.add("done"); });

  // ---------- one screen ahead -> preload; on screen -> play; off screen -> pause ----------
  const seen = new Set();
  const ahead = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (e.isIntersecting && motionOn() && v.preload !== "auto") { v.preload = "auto"; v.load(); }
  }), { rootMargin: "100% 0px" });
  const onScreen = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target.querySelector("video");
    if (e.isIntersecting && e.intersectionRatio > 0) { seen.add(v); if (motionOn()) play(v); } else { seen.delete(v); v.pause(); }
  }), { threshold: [0, 0.02] });
  scenes.forEach((s) => { ahead.observe(s.querySelector("video")); onScreen.observe(s); });
  const kick = () => { if (motionOn()) seen.forEach((v) => { if (v.paused) play(v); }); };
  ["pointerdown", "touchstart", "keydown"].forEach((ev) => window.addEventListener(ev, kick, { passive: true }));

  // ---------- the gold dust (dust.js) reads the hero bottle's mapping ----------
  const hero = { amt: 1, v: null, portrait: false };
  function heroMap() { hero.v = view(0); hero.portrait = portraitQ.matches; }

  let rz = 0;
  function layout() { heroMap(); placeLabels(); }
  window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(layout, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);

  function start() {
    layout();
    vids.forEach((v) => { if (seen.has(v)) { if (v.preload !== "auto") { v.preload = "auto"; v.load(); } play(v); } });
  }
  function stop() { vids.forEach((v) => v.pause()); }
  layout();

  window.SolenneFilm = {
    start, stop,
    goHold: (h) => window.scrollTo(0, scenes[h - 1].getBoundingClientRect().top + window.scrollY),
    get hero() { return motionOn() ? hero : null; },
    videos: () => vids.map((v) => ({ src: v.currentSrc, t: +v.currentTime.toFixed(2), paused: v.paused, rs: v.readyState })),
  };
})();
