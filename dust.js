// SOLENNE gold dust: a 2D particle layer over the hero loop. The particles rest on the bottle's own edges and glints
// (points sampled from the 4K hero still), dissolve off it into a drifting cloud, and re-form on the glass. 9 s cycle.
// Drawn only while hold 1 is on screen and motion is on; never with reduced motion.
(function () {
  const H = document.documentElement;
  const lv = document.getElementById("loopcv"), stage = document.getElementById("stage"), film = document.querySelector(".film");
  if (!lv || !stage || !window.SolenneFilm) return;
  const cv = document.createElement("canvas"); cv.id = "dust"; cv.setAttribute("aria-hidden", "true");
  lv.after(cv);
  const g = cv.getContext("2d");

  // bottle edge points of p1-3840 (x, y in 3840 px); see tools/dust_points.py
  let PTS = null;
  fetch("film/dust.json").then((r) => r.json()).then((a) => { PTS = a; build(); }).catch(() => {});

  const CYCLE = 9;
  let parts = [], portrait = null, W = 0, Hh = 0, dpr = 1, vis = false, raf = 0, t0 = performance.now();
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; })();

  // round gold sprites (pale, gold, amber), drawn additively
  function sprite(c) {
    const s = document.createElement("canvas"); s.width = s.height = 32;
    const x = s.getContext("2d"), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, `rgba(${c},1)`); gr.addColorStop(0.25, `rgba(${c},.75)`); gr.addColorStop(1, `rgba(${c},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32); return s;
  }
  const SPR = [sprite("255,240,200"), sprite("236,196,110"), sprite("201,150,72")];

  function build() {
    if (!PTS) return;
    portrait = matchMedia("(orientation: portrait)").matches;
    const n = Math.min(PTS.length / 2, portrait ? 900 : 1500);
    const step = PTS.length / 2 / n;
    parts = [];
    for (let k = 0; k < n; k++) {
      const j = Math.floor(k * step) * 2;
      const hx = PTS[j] / 2, hy = PTS[j + 1] / 2;           // 1920 units
      const yN = (hy - 160) / 700;                          // 0 = cap top, 1 = base
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd());
      parts.push({
        hx, hy,
        // cloud position: a soft ellipse up and away from the text side, a little spread toward the bottle
        cx: Math.cos(a) * r * 360, cy: Math.sin(a) * r * 250,
        out: yN * 0.9 + rnd() * 0.35,                      // top leaves first
        back: (1 - yN) * 0.5 + rnd() * 0.4,                 // base re-forms first, the cap last
        sz: 0.7 + Math.pow(rnd(), 2.2) * 2.2,
        tw: rnd() * Math.PI * 2, sp: 0.6 + rnd() * 1.6,
        c: rnd() < 0.3 ? 0 : rnd() < 0.7 ? 1 : 2,
        sw: 24 + rnd() * 60, sf: 0.5 + rnd() * 0.9, sa: rnd() * Math.PI * 2,
      });
    }
  }
  function resize() {
    W = stage.clientWidth; Hh = stage.clientHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr);
    if (portrait !== matchMedia("(orientation: portrait)").matches) build();
  }
  window.addEventListener("resize", resize); resize();

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const eOut = (t) => 1 - Math.pow(1 - t, 3);
  const eIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function draw(now) {
    raf = 0;
    const hero = window.SolenneFilm.hero;
    const painted = lv.classList.contains("on") || document.getElementById("still").classList.contains("on") || document.getElementById("poster").classList.contains("gone");
    const on = vis && painted && hero && hero.v && hero.amt > 0.01 && H.dataset.motion === "on" && !document.hidden && parts.length;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    if (!on) { cv.style.opacity = "0"; if (vis) raf = requestAnimationFrame(draw); return; }
    cv.style.opacity = String(hero.amt);
    const v = hero.v, s = v.s, t = ((now - t0) / 1000) % CYCLE, T = (now - t0) / 1000;
    // the cloud gathers away from the stage text: text sits on the inline-start side at hold 1
    const side = hero.portrait ? 0 : H.dir === "rtl" ? -1 : 1;
    const ccx = 958 + side * 400, ccy = hero.portrait ? 260 : 360;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = "lighter";
    const unit = Math.max(0.55, s * 1.25);                 // sprite size follows the bottle's scale
    for (const p of parts) {
      // phase: 0 rest on the glass, 1 fully in the cloud
      const go = eOut(clamp((t - 2.6 - p.out) / 1.7, 0, 1));
      const ret = eIO(clamp((t - 5.9 - p.back) / 2.0, 0, 1));
      const f = go * (1 - ret);
      // curved path: lift first, then sweep across to the cloud
      const tx = ccx + p.cx, ty = ccy + p.cy;
      const lift = Math.sin(f * Math.PI) * -120;
      const swirl = f * p.sw;
      let x = p.hx + (tx - p.hx) * f + Math.sin(T * p.sf + p.sa) * swirl;
      let y = p.hy + (ty - p.hy) * f + lift + Math.cos(T * p.sf * 0.8 + p.sa) * swirl * 0.7;
      // at rest: a faint glint along the edges; airborne: bright; landing: a short flash
      const tw = 0.5 + 0.5 * Math.sin(T * p.sp * 2.2 + p.tw);
      const land = ret > 0.85 && ret < 1 ? (1 - Math.abs((ret - 0.925) / 0.075)) * 0.8 : 0;
      let a = (0.06 + 0.22 * tw * tw) * (1 - f) + (0.55 + 0.4 * tw) * Math.sin(Math.min(1, f * 1.3) * Math.PI * 0.5) + land;
      a = clamp(a, 0, 1);
      if (a < 0.02) continue;
      const r = p.sz * unit * (1 + f * 0.6) * 3;
      g.globalAlpha = a;
      g.drawImage(SPR[p.c], x * s + v.ox - r / 2, y * s + v.oy - r / 2, r, r);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    raf = requestAnimationFrame(draw);
  }
  // run only while the film is on screen
  new IntersectionObserver((es) => {
    vis = es[0].isIntersecting;
    if (vis && !raf) raf = requestAnimationFrame(draw);
  }).observe(film);
  window.SolenneDust = { get count() { return parts.length; }, get opacity() { return +cv.style.opacity || 0; } };
})();
