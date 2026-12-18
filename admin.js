// SOLENNE admin: Google sign-in (LumOriUriya only), sizes and prices (solenne.products), reservations (read), site settings.
(function () {
  const ADMIN_EMAIL = "lumoriuriya@gmail.com";
  const SCHEMA = window.DB.schema;
  const sb = window.supabase.createClient(window.DB.url, window.DB.key);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ils = (n) => "₪" + Number(n).toLocaleString("he-IL");
  const L = ["he", "en", "ru", "ar"];
  const products = () => sb.schema(SCHEMA).from("products");
  let rows = [], editing = null;

  function toast(t) {
    const el = $("toast"); el.textContent = t; el.classList.add("show");
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 2200);
  }

  // ---------- auth ----------
  async function route() {
    const { data } = await sb.auth.getSession();
    const email = data.session?.user?.email?.toLowerCase();
    if (email && email !== ADMIN_EMAIL) {
      await sb.auth.signOut();
      $("loginMsg").textContent = `${email} לא מורשה לניהול האתר.`;
      return route();
    }
    $("loginView").hidden = !!email;
    $("appView").hidden = !email;
    if (email) { load(); }
  }
  $("googleBtn").onclick = async () => {
    $("loginMsg").textContent = "";
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: location.origin + location.pathname, queryParams: { login_hint: ADMIN_EMAIL, prompt: "select_account" } },
    });
    if (error) $("loginMsg").textContent = error.message;
  };
  $("logoutBtn").onclick = async () => { await sb.auth.signOut(); route(); };

  // ---------- tabs ----------
  document.querySelector(".tabs").onclick = (e) => {
    const b = e.target.closest("[data-tab]"); if (!b) return;
    document.querySelectorAll(".tabs [data-tab]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    $("productsTab").hidden = b.dataset.tab !== "products";
    $("resTab").hidden = b.dataset.tab !== "res";
    if (b.dataset.tab === "res") loadRes(); else load();
  };

  // ---------- products ----------
  async function load() {
    $("list").innerHTML = `<p class="empty">טוען…</p>`;
    const { data, error } = await products().select("*").order("sort").order("size_ml");
    if (error) { $("list").innerHTML = `<p class="empty">שגיאה בטעינה: ${esc(error.message)}. צריך להריץ את supabase/setup.sql ולהוסיף את solenne ל־Exposed schemas.</p>`; return; }
    rows = data;
    $("countLine").textContent = `${rows.length} גדלים, ${rows.filter((r) => r.available).length} זמינים להזמנה`;
    $("listStatus").textContent = $("countLine").textContent;
    $("list").innerHTML = !rows.length ? `<p class="empty">אין עדיין גדלים. לחצו על "גודל חדש".</p>` : rows.map((r) => `
      <button type="button" class="item${r.available ? "" : " is-off"}" data-id="${r.id}" aria-label="עריכת ${esc(r.size_ml)} מ״ל">
        <span class="item-body">
          <span class="item-cat">${r.available ? "זמין" : "לא זמין"}</span>
          <b>${esc(r.name?.he || r.size_ml + " מ״ל")}</b>
          <small dir="ltr">${esc(r.name?.en || "")}</small>
          <span class="price">${ils(r.price)}</span>
        </span>
      </button>`).join("");
  }
  $("list").onclick = (e) => { const it = e.target.closest(".item"); if (it) openEdit(rows.find((r) => r.id === +it.dataset.id)); };

  function openEdit(r) {
    editing = r || null;
    $("editTitle").textContent = r ? "עריכת גודל" : "גודל חדש";
    const d = r || { size_ml: "", price: "", sort: (rows.at(-1)?.sort || 0) + 1, name: {}, available: true };
    $("f_size").value = d.size_ml; $("f_price").value = d.price; $("f_sort").value = d.sort ?? 0;
    L.forEach((l) => ($("f_name_" + l).value = d.name?.[l] || ""));
    $("f_available").checked = !!d.available;
    $("deleteBtn").hidden = !r; $("editMsg").textContent = "";
    $("editDlg").showModal();
  }
  $("addBtn").onclick = () => openEdit(null);
  $("cancelBtn").onclick = () => $("editDlg").close();
  $("editForm").onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("saveBtn"); btn.disabled = true; $("editMsg").textContent = "";
    try {
      const name = {}; L.forEach((l) => (name[l] = $("f_name_" + l).value.trim()));
      const rec = {
        size_ml: Math.round(+$("f_size").value || 0), price: Math.round(+$("f_price").value || 0),
        sort: Math.round(+$("f_sort").value || 0), name, available: $("f_available").checked, updated_at: new Date().toISOString(),
      };
      if (!rec.size_ml) throw new Error("צריך נפח במ״ל");
      const { error } = editing ? await products().update(rec).eq("id", editing.id) : await products().insert(rec);
      if (error) throw error;
      $("editDlg").close(); toast("נשמר, מופיע באתר"); load();
    } catch (err) { $("editMsg").textContent = err.message || String(err); }
    finally { btn.disabled = false; }
  };
  $("deleteBtn").onclick = async () => {
    if (!editing || !confirm(`למחוק את הגודל ${editing.size_ml} מ״ל?`)) return;
    const { error } = await products().delete().eq("id", editing.id);
    if (error) { $("editMsg").textContent = error.message; return; }
    $("editDlg").close(); toast("נמחק"); load();
  };

  // ---------- reservations (read only for the admin; anon can only insert) ----------
  async function loadRes() {
    $("resList").innerHTML = `<p class="empty">טוען…</p>`;
    const { data, error } = await sb.schema(SCHEMA).from("reservations").select("*").order("created_at", { ascending: false }).limit(500);
    if (error) { $("resList").innerHTML = `<p class="empty">שגיאה בטעינה: ${esc(error.message)}</p>`; return; }
    $("resCount").textContent = `${data.length} הזמנות`;
    $("resList").innerHTML = !data.length ? `<p class="empty">עוד אין הזמנות.</p>` : data.map((r) => `
      <article class="res-row">
        <p><b>${esc(r.name)}</b></p>
        <p dir="ltr"><a class="link" href="mailto:${esc(r.email)}">${esc(r.email)}</a></p>
        <p>${esc(r.size_ml)} מ״ל</p>
        <p><time datetime="${esc(r.created_at)}">${new Date(r.created_at).toLocaleString("he-IL")}</time> <span class="muted">(${esc(r.lang || "")})</span></p>
        ${r.message ? `<p class="msg-t">${esc(r.message)}</p>` : ""}
      </article>`).join("");
  }

  // ---------- site settings ----------
  const settings = () => sb.schema(SCHEMA).from("settings");
  let sData = {};
  $("settingsBtn").onclick = async () => {
    $("setMsg").textContent = "טוען…";
    const { data, error } = await settings().select("data").eq("id", 1).maybeSingle();
    $("setMsg").textContent = error ? "טבלת ההגדרות עוד לא קיימת: צריך להריץ את supabase/setup.sql" : "";
    sData = data?.data || {};
    $("s_email").value = sData.email || "";
    $("setDlg").showModal();
  };
  $("setCancel").onclick = () => $("setDlg").close();
  $("setForm").onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("setSave"); btn.disabled = true; $("setMsg").textContent = "";
    try {
      const d = { ...sData, email: $("s_email").value.trim() };
      const { error } = await settings().upsert({ id: 1, data: d, updated_at: new Date().toISOString() });
      if (error) throw error;
      $("setDlg").close(); toast("נשמר, מופיע באתר");
    } catch (err) { $("setMsg").textContent = err.message || String(err); }
    finally { btn.disabled = false; }
  };

  sb.auth.onAuthStateChange(() => {});
  route();
})();
