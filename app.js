// SOLENNE page behaviour: language, header, motion control, bottles (prices from solenne.products), reservation form.
(function () {
  const $ = (id) => document.getElementById(id);
  const H = document.documentElement;
  const I = window.I18N, t = I.t, lang = I.lang;
  const DB = window.DB;
  const isPlaceholder = (e) => !e || /example\.|placeholder|הדוגמה|примерн|المثال/i.test(e);

  I.apply();

  // ---------- language selects ----------
  ["langSel", "langSel2"].forEach((id) => {
    const s = $(id); if (!s) return;
    s.value = lang;
    s.addEventListener("change", () => I.set(s.value));
  });

  // ---------- header ----------
  const hdr = $("hdr"), film = document.querySelector(".film");
  function hdrState() {
    const solid = H.dataset.motion === "off" ? window.scrollY > 8 : film.getBoundingClientRect().bottom <= 70;
    hdr.classList.toggle("solid", solid);
  }
  window.addEventListener("scroll", hdrState, { passive: true });
  hdrState();
  const burger = $("burger"), nav = $("nav");
  function menu(open) {
    burger.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("open", open);
    burger.setAttribute("aria-label", t(open ? "close" : "menu"));
  }
  burger.addEventListener("click", () => menu(burger.getAttribute("aria-expanded") !== "true"));
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) menu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { menu(false); burger.focus(); } });

  // ---------- motion control ----------
  const mBtn = $("motionBtn");
  function seqImages() {
    document.querySelectorAll("#seq img[data-src]").forEach((im) => {
      const n = im.dataset.src;
      im.srcset = `img/p${n}-1920.webp 1920w, img/p${n}-3840.webp 3840w`;
      im.sizes = "100vw"; im.loading = "lazy"; im.decoding = "async";
      im.src = `img/p${n}-1920.webp`;
      im.removeAttribute("data-src");
    });
  }
  function motion(m, save) {
    H.dataset.motion = m;
    if (save) { try { localStorage.setItem("siteMotion", m); } catch (e) {} }
    mBtn.textContent = t(m === "on" ? "motion_on" : "motion_off");
    mBtn.setAttribute("aria-pressed", String(m === "on"));
    if (m === "off") { window.SolenneFilm.stop(); seqImages(); } else window.SolenneFilm.start();
    hdrState();
  }
  mBtn.addEventListener("click", () => motion(H.dataset.motion === "on" ? "off" : "on", true));
  motion(H.dataset.motion, false);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => window.dispatchEvent(new Event("resize")));

  // ---------- bottles ----------
  const fmt = (n) => "₪" + Number(n).toLocaleString(lang === "ar" ? "en-US" : lang === "he" ? "he-IL" : lang);
  const MARK = { 30: 31.3, 50: 47.7, 100: 67.2 };   // x of each bottle in p8, % of the image width
  let products = window.PRODUCTS.slice(), size = 50;
  function renderSizes() {
    const pills = $("pills"), sel = $("fSize");
    pills.innerHTML = ""; sel.innerHTML = "";
    products.forEach((p) => {
      const id = "sz" + p.size_ml;
      const lab = document.createElement("label"); lab.className = "pill";
      const inp = document.createElement("input");
      inp.type = "radio"; inp.name = "size"; inp.value = p.size_ml; inp.id = id; inp.checked = p.size_ml === size;
      const sp = document.createElement("span"); sp.textContent = t("ml", { n: p.size_ml });
      lab.append(inp, sp); pills.appendChild(lab);
      inp.addEventListener("change", () => { size = p.size_ml; showSize(); });
      const o = document.createElement("option"); o.value = p.size_ml; o.textContent = t("ml", { n: p.size_ml }); sel.appendChild(o);
    });
    sel.value = size;
    showSize();
  }
  function showSize() {
    const p = products.find((x) => x.size_ml === size) || products[0];
    $("price").textContent = fmt(p.price);
    const av = $("avail"); av.hidden = p.available !== false; av.textContent = p.available === false ? t("unavailable") : "";
    if (MARK[p.size_ml] != null) { $("bMark").style.left = MARK[p.size_ml] + "%"; $("bMark").hidden = false; } else $("bMark").hidden = true;
  }
  $("reserveSize").addEventListener("click", () => { $("fSize").value = size; });
  renderSizes();

  async function loadProducts() {
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(`${DB.url}/rest/v1/products?select=size_ml,price,name,available,sort&order=sort.asc,size_ml.asc`, {
        headers: { apikey: DB.key, Authorization: "Bearer " + DB.key, "Accept-Profile": DB.schema }, signal: ctl.signal,
      });
      clearTimeout(to);
      if (!r.ok) return;
      const rows = await r.json();
      if (Array.isArray(rows) && rows.length) {
        products = rows.map((x) => ({ size_ml: +x.size_ml, price: +x.price, available: x.available !== false, name: x.name || {} }));
        if (!products.some((p) => p.size_ml === size)) size = products[0].size_ml;
        renderSizes();
      }
    } catch (e) { /* keep the data.js fallback */ }
  }
  loadProducts();

  // ---------- reservation form ----------
  const form = $("rForm"), out = $("fMsgOut"), send = $("fSend");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    out.textContent = ""; out.classList.remove("err");
    let bad = null;
    ["fName", "fEmail", "fSize", "fConsent"].forEach((id) => {
      const el = $(id), ok = el.checkValidity();
      el.setAttribute("aria-invalid", String(!ok));
      if (!ok && !bad) bad = el;
    });
    if (bad) { bad.reportValidity(); bad.focus(); return; }
    send.disabled = true; send.textContent = t("f_sending");
    try {
      const r = await fetch(`${DB.url}/rest/v1/reservations`, {
        method: "POST",
        headers: { apikey: DB.key, Authorization: "Bearer " + DB.key, "Content-Type": "application/json", "Content-Profile": DB.schema, Prefer: "return=minimal" },
        body: JSON.stringify({
          name: $("fName").value.trim().slice(0, 120), email: $("fEmail").value.trim().slice(0, 200),
          size_ml: +$("fSize").value, message: $("fMsg").value.trim().slice(0, 2000), consent: true, lang,
        }),
      });
      if (!r.ok) throw new Error(String(r.status));
      form.reset(); $("fSize").value = size;
      out.textContent = t("f_ok");
    } catch (err) {
      out.textContent = t("f_err"); out.classList.add("err");
    } finally { send.disabled = false; send.textContent = t("f_send"); }
  });

  // contact email for the legal pages is used only when it is real
  window.SOLENNE_CONTACT = isPlaceholder(window.BRAND.email) ? "" : window.BRAND.email;
})();
