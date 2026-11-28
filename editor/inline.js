// Edit mode for the portfolio. Loaded only by the local editor (editar.bat), never on the public website.
// Every text of the page is edited in place: click, type, and click outside (or press Enter).
(() => {
  "use strict";
  const P = PORTFOLIO;
  window.PORTFOLIO_EDIT = true;
  const $ = (s, r = document) => r.querySelector(s);
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (txt, cls = "", onclick) => { const b = mk("button", "ed-btn " + cls, txt); b.type = "button"; if (onclick) b.onclick = onclick; return b; };
  const api = async (url, body) => {
    const r = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
    return r.json();
  };
  const decode = (s) => { const t = document.createElement("textarea"); t.innerHTML = s; return t.value; };
  const toMd = (h) => decode(String(h ?? "").replace(/<strong>(.*?)<\/strong>/g, "**$1**").replace(/<br\s*\/?>/g, " "));
  const isBi = (v) => v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).every((k) => k === "es" || k === "en");
  const trEs = (v) => (v == null ? "" : typeof v === "string" ? v : v.es ?? "");

  // ---------- Paths like "experiencia.0.tareas.2" point into PORTFOLIO ----------
  const parse = (path) => path.split(".").map((k) => (/^\d+$/.test(k) ? +k : k));
  const getAt = (path) => parse(path).reduce((o, k) => (o == null ? undefined : o[k]), P);
  const parentOf = (path) => { const ks = parse(path), key = ks.pop(); return [ks.reduce((o, k) => o[k], P), key]; };
  const RAW = new Set(["desde", "hasta", "icono"]);
  const NOUN = { experiencia: "puesto", proyectos: "proyecto", servicios: "tarjeta", habilidades: "grupo", educacion: "estudio", tareas: "tarea", etiquetas: "etiqueta" };
  const NEW = {
    experiencia: () => ({ cargo: "", empresa: "", desde: "", hasta: null, lugar: "", tareas: [] }),
    proyectos: () => ({ nombre: "", subtitulo: "", descripcion: "", tareas: [], etiquetas: [] }),
    servicios: () => ({ icono: "⭐", titulo: "", texto: "" }),
    habilidades: () => ({ titulo: "", etiquetas: [] }),
    educacion: () => ({ titulo: "", detalle: "" }),
    tareas: () => "",
    etiquetas: () => "",
  };
  const listKey = (path) => parse(path).filter((k) => typeof k === "string").at(-1);

  // ---------- Undo ----------
  const undoStack = [];
  const undoBtn = btn("↶ Deshacer", "", () => {
    const s = undoStack.pop(); if (!s) return;
    const d = JSON.parse(s);
    Object.keys(P).forEach((k) => delete P[k]);
    Object.assign(P, d);
    refresh(); setDirty(true);
    undoBtn.disabled = !undoStack.length;
  });
  function snapshot() { undoStack.push(JSON.stringify(P)); if (undoStack.length > 100) undoStack.shift(); undoBtn.disabled = false; }

  // ---------- Text editing ----------
  const escT = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\u00a0/g, " ");
  // Only plain text and bold survive (Ctrl+B = bold)
  function cleanHtml(node) {
    let out = "";
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) out += escT(n.nodeValue);
      else if (n.nodeName === "BR") out += " ";
      else if (n.nodeName === "B" || n.nodeName === "STRONG") { const inner = cleanHtml(n); if (inner.trim()) out += `<strong>${inner}</strong>`; }
      else if (n.nodeType === 1) out += cleanHtml(n);
    });
    return out.replace(/\s+/g, " ").replace(/<\/strong><strong>/g, "").trim();
  }
  const sameHtml = (a, b) => { const x = mk("div"), y = mk("div"); x.innerHTML = a || ""; y.innerHTML = b || ""; return cleanHtml(x) === cleanHtml(y); };
  const rawHtml = (path) => {
    const v = getAt(path), key = parse(path).at(-1);
    return RAW.has(key) ? escT(String(v ?? "")) : tr(v);
  };

  function setText(path, html) {
    const [obj, key] = parentOf(path), cur = obj[key];
    if (!html) {
      if (lang === "en" && isBi(cur)) obj[key] = cur.es;
      else if (lang === "es" && typeof key === "number") obj.splice(key, 1); // empty task/tag = removed
      else if (lang === "es") delete obj[key];
      return;
    }
    if (lang === "es") obj[key] = isBi(cur) ? { ...cur, es: html } : html;
    else obj[key] = isBi(cur) ? { ...cur, en: html } : cur && !sameHtml(cur, html) ? { es: cur, en: html } : html;
  }

  function commit(el) {
    const path = el.dataset.p, key = parse(path).at(-1);
    if (RAW.has(key)) {
      let v = el.textContent.replace(/\s+/g, " ").trim();
      if (key === "hasta" && (!v || /^(presente|present|actual)$/i.test(v))) v = null;
      if ((key === "desde" || key === "hasta") && v && !/^\d{2}\/\d{4}$/.test(v)) {
        toast("✗ Fecha no válida: usa el formato MM/AAAA, por ejemplo 12/2026.", "err");
        return;
      }
      if ((getAt(path) ?? null) === (v || null)) return;
      snapshot();
      const [obj] = parentOf(path);
      if (v === null && key === "hasta") obj.hasta = null; else if (!v) delete obj[key]; else obj[key] = v;
      setDirty(true);
      return;
    }
    const html = cleanHtml(el);
    const [obj, k] = parentOf(path);
    // A new task/tag left empty simply disappears
    if (!html && typeof k === "number" && !tr(obj[k])) { obj.splice(k, 1); return; }
    if (sameHtml(rawHtml(path), html)) return;
    snapshot(); setText(path, html); setDirty(true);
  }

  document.addEventListener("focusin", (e) => {
    const el = e.target.closest?.("[data-p]");
    if (!el || el.dataset.editing) return;
    el.dataset.editing = "1";
    const raw = rawHtml(el.dataset.p);
    // Show the stored text (e.g. {años} instead of the computed number, empty end date instead of "Presente")
    if (!sameHtml(el.innerHTML, raw)) { el.innerHTML = raw; caretEnd(el); }
  });
  document.addEventListener("focusout", (e) => {
    const el = e.target.closest?.("[data-p]");
    // Re-rendering removes the focused element, which also fires focusout: ignore those
    if (!el || rendering || !el.isConnected) return;
    if (!el.dataset.cancel) commit(el);
    setTimeout(refresh, 0);
  });
  document.addEventListener("keydown", (e) => {
    const el = e.target.closest?.("[data-p]");
    if (!el) {
      if (e.key === "Escape" && drawer) closeDrawer();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.target.closest?.("input, textarea") && !undoBtn.disabled) { e.preventDefault(); undoBtn.click(); }
      return;
    }
    if (e.key === "Enter") { e.preventDefault(); el.blur(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") { e.preventDefault(); document.execCommand("bold"); }
    if (e.key === "Escape") { el.dataset.cancel = "1"; el.blur(); }
  });
  document.addEventListener("paste", (e) => {
    if (!e.target.closest?.("[data-p]")) return;
    e.preventDefault();
    document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s+/g, " "));
  });
  function caretEnd(el) {
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  // ---------- Links, flags, logos, photo, years ----------
  const pickFile = (accept) => new Promise((ok) => { const i = mk("input"); i.type = "file"; i.accept = accept; i.onchange = () => ok(i.files[0]); i.click(); });
  const readURL = (f) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });
  function setValue(path, v) {
    snapshot();
    const [obj, key] = parentOf(path);
    if (v == null || v === "") delete obj[key]; else obj[key] = v;
    refresh(); setDirty(true);
  }
  const ASK = {
    link: ["Dirección del enlace (URL). Vacío = quitar el enlace:", (v) => !v || /^https?:\/\//.test(v) || "La dirección debe empezar por https://"],
    email: ["Tu email (también recibe los mensajes del formulario de contacto):", (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) || "Email no válido."],
    flag: ["Código del país para la bandera (es, ar, cl, co, mx, us…). Vacío = sin bandera:", (v) => !v || /^[a-z]{2}$/.test(v) || "Usa el código de 2 letras, por ejemplo es."],
  };
  async function editUrl(el) {
    const path = el.dataset.url, kind = el.dataset.kind;
    if (kind === "logo") {
      const f = await pickFile("image/png,image/jpeg"); if (!f) return;
      if (f.size > 2e6) return alert("El logo debe pesar menos de 2 MB.");
      const empresa = toMd(trEs(getAt(path.replace(/\.logo$/, ".empresa")))) || "logo";
      const res = await api("/api/upload", { name: empresa, data: await readURL(f), type: f.type });
      if (!res.ok) return toast("✗ No se pudo guardar el logo.", "err", res.log);
      return setValue(path, res.path);
    }
    const [q, check] = ASK[kind];
    let v = prompt(q, getAt(path) ?? "");
    if (v == null) return;
    v = v.trim(); if (kind === "flag") v = v.toLowerCase();
    const ok = check(v); if (ok !== true) return alert(ok);
    if (path === "contacto.whatsapp" && v) {
      const t = prompt("Texto que se muestra en el enlace de WhatsApp:", toMd(tr(P.contacto.whatsappTexto)) || "Escríbeme por WhatsApp");
      if (t != null && t.trim()) { snapshot(); setText("contacto.whatsappTexto", escT(t.trim())); }
    }
    setValue(path, v);
  }

  let photo = null;
  async function changePhoto() {
    const f = await pickFile("image/*"); if (!f) return;
    const img = new Image(); img.src = URL.createObjectURL(f); await img.decode();
    // Square crop (slightly towards the top for portrait photos, where the face usually is)
    const s = Math.min(img.width, img.height), size = Math.min(800, s);
    const x = (img.width - s) / 2, y = (img.height - s) * (img.height > img.width ? 0.3 : 0.5);
    const c = mk("canvas"); c.width = c.height = size;
    c.getContext("2d").drawImage(img, x, y, s, s, 0, 0, size, size);
    photo = c.toDataURL("image/jpeg", 0.9);
    $(".avatar img").src = photo;
    setDirty(true);
    toast("📷 Foto cambiada. Pulsa <b>Guardar y publicar</b> para subirla a tu web.", "ok");
  }
  function editStart() {
    const v = prompt("¿Cuándo empezaste tu carrera? (MM/AAAA)\nCon esto se calculan solos los años de experiencia.", P.perfil.inicioCarrera || "");
    if (v == null) return;
    if (!/^\d{2}\/\d{4}$/.test(v.trim())) return alert("Usa el formato MM/AAAA, por ejemplo 03/2021.");
    setValue("perfil.inicioCarrera", v.trim());
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest(".ed-bar, .ed-drawer, .ed-tb, .ed-toast")) return;
    const u = e.target.closest("[data-url]");
    if (u) { e.preventDefault(); return editUrl(u); }
    if (e.target.closest(".avatar")) { e.preventDefault(); return changePhoto(); }
    if (e.target.closest("#years")) { e.preventDefault(); return editStart(); }
    // Inside the content, links must not navigate while editing
    if (e.target.closest("main a")) e.preventDefault();
  }, true);

  // ---------- Toolbar of each item: move, highlight, delete ----------
  const tb = mk("div", "ed-tb");
  let tbItem = null, tbTimer;
  function showTb(item) {
    tbItem?.classList.remove("ed-hover");
    tbItem = item;
    if (!item || !item.isConnected) { tb.style.display = "none"; tbItem = null; return; }
    item.classList.add("ed-hover");
    const path = item.dataset.i, [list, idx] = parentOf(path), key = listKey(path), noun = NOUN[key] || "elemento";
    const isObj = typeof list[idx] === "object";
    const act = (fn) => () => { snapshot(); fn(); showTb(null); refresh(); setDirty(true); };
    const move = (d) => act(() => { const [x] = list.splice(idx, 1); list.splice(idx + d, 0, x); });
    const up = btn("↑", "ed-btn--sm", move(-1)), down = btn("↓", "ed-btn--sm", move(1));
    up.title = "Mover antes"; down.title = "Mover después";
    up.disabled = idx === 0; down.disabled = idx === list.length - 1;
    const parts = [mk("span", "ed-tb__lbl", noun), up, down];
    if (key === "experiencia" || key === "proyectos") {
      const on = !!list[idx].destacado;
      const star = btn(on ? "★ Destacado" : "☆ Destacar", "ed-btn--sm" + (on ? " ed-add" : ""), act(() => list.forEach((x, i) => (x.destacado = i === idx && !on))));
      star.title = key === "experiencia" ? "Resaltar este puesto (punto verde)" : "Tarjeta grande destacada";
      parts.push(star);
    }
    parts.push(btn("✕ Eliminar", "ed-btn--sm ed-btn--danger", () => {
      if (isObj && !confirm(`¿Eliminar este ${noun}? (Puedes deshacerlo con ↶ Deshacer)`)) return;
      act(() => list.splice(idx, 1))();
    }));
    tb.replaceChildren(...parts);
    tb.style.display = "flex";
    const r = item.getBoundingClientRect();
    tb.style.top = `${scrollY + r.top - tb.offsetHeight + 2}px`;
    tb.style.left = `${Math.max(8, scrollX + r.right - tb.offsetWidth)}px`;
  }
  document.addEventListener("mouseover", (e) => {
    if (drawer) return;
    if (tb.contains(e.target)) return clearTimeout(tbTimer);
    const item = e.target.closest("[data-i]");
    if (item === tbItem) return clearTimeout(tbTimer);
    clearTimeout(tbTimer);
    // Leaving towards a parent (or the toolbar) waits a moment so the toolbar can be reached
    if (!item || (tbItem && item.contains(tbItem))) tbTimer = setTimeout(() => showTb(item), 450);
    else showTb(item);
  });

  // ---------- "+ Añadir" buttons and decoration after every render ----------
  const STATIC_LISTS = [["#hero-badges", "perfil.etiquetas"], ["#timeline", "experiencia"], ["#projects", "proyectos"], ["#services", "servicios"], ["#skills", "habilidades"]];
  function addItem(path) {
    const [obj, key] = parentOf(path);
    if (!Array.isArray(obj[key])) obj[key] = [];
    snapshot();
    obj[key].push(NEW[listKey(path)]());
    const np = `${path}.${obj[key].length - 1}`;
    refresh(); setDirty(true);
    const el = $(`[data-p="${np}"]`) || $(`[data-i="${np}"] [data-p]`);
    if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus(); }
  }
  function decorate() {
    STATIC_LISTS.forEach(([sel, path]) => { const c = $(sel); if (c) c.dataset.l = path; });
    document.querySelectorAll("[data-p]").forEach((el) => {
      el.contentEditable = "true"; el.spellcheck = true;
      // Empty optional fields of an item (project, link...) stay hidden until you hover the item
      if (!el.textContent.trim() && el.closest("[data-i]") && /opcional/.test(el.dataset.ph)) (el.closest("p") || el).classList.add("ed-opt");
    });
    document.querySelectorAll("a.ed-empty").forEach((a) => a.classList.add("ed-opt"));
    document.querySelectorAll(".ed-add-inline").forEach((b) => b.remove());
    document.querySelectorAll("[data-l]").forEach((c) => {
      const k = listKey(c.dataset.l), b = btn(`+ ${NOUN[k] === "grupo" ? "grupo de habilidades" : NOUN[k]}`, "ed-add-inline", () => addItem(c.dataset.l));
      b.title = `Añadir ${NOUN[k]}`;
      c.after(b);
    });
    langLbl.innerHTML = `Editando en <b>${lang === "es" ? "ESPAÑOL" : "INGLÉS"}</b>`;
    langLbl.title = "Cambia el idioma arriba (ES/EN) para editar la otra versión. Si un texto no tiene versión en inglés, se usa el español.";
    showTb(null);
  }
  const renderOriginal = window.renderContent;
  window.renderContent = function () { renderOriginal(); decorate(); };
  let rendering = false;
  function refresh() {
    const active = document.activeElement?.closest?.("[data-p]")?.dataset.p;
    rendering = true;
    try { applyLang(lang); } finally { rendering = false; }
    const el = active && $(`[data-p="${active}"]`);
    if (el) { el.focus(); caretEnd(el); }
  }

  // ---------- Drawer (new job / history) ----------
  let drawer = null;
  function closeDrawer() { drawer?.remove(); drawer = null; document.body.style.overflow = ""; }
  function openDrawer(title, help, body, footerButtons) {
    closeDrawer(); showTb(null);
    const overlay = mk("div", "ed-overlay"), d = mk("aside", "ed-drawer");
    overlay.onclick = () => confirm("¿Cerrar este panel?") && closeDrawer();
    const head = mk("header"); head.append(mk("h3", null, title)); if (help) head.append(mk("p", null, help));
    const b = mk("div", "ed-body"); b.append(body);
    const foot = mk("footer"); foot.append(...footerButtons);
    d.append(head, b, foot);
    drawer = mk("div"); drawer.append(overlay, d); document.body.append(drawer);
    document.body.style.overflow = "hidden";
    return b;
  }

  // ---------- Save / publish ----------
  let dirty = false;
  const bar = mk("div", "ed-bar"), state = mk("span", "ed-state"), langLbl = mk("span", "ed-lang");
  function setDirty(v) { dirty = v; bar.classList.toggle("dirty", v); state.textContent = v ? "● Cambios sin publicar" : "✓ Publicado"; }
  addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  function toast(html, cls, log) {
    document.querySelector(".ed-toast")?.remove();
    const t = mk("div", "ed-toast " + (cls || "")); t.innerHTML = html;
    if (log) { const d = mk("details"); d.append(mk("summary", null, "Ver detalle"), mk("pre", null, log)); t.append(d); }
    document.body.append(t);
    if (cls === "ok" || cls === "err") setTimeout(() => t.remove(), cls === "ok" ? 7000 : 12000);
    t.onclick = (e) => { if (e.target.tagName !== "SUMMARY") t.remove(); };
  }

  // Empty fields and list items are dropped before saving
  const KEEP = new Set(["experiencia", "proyectos", "servicios", "habilidades", "educacion"]);
  function prune(v) {
    if (Array.isArray(v)) return v.map(prune).filter((x) => x !== "" && x != null && !(typeof x === "object" && !Array.isArray(x) && !Object.keys(x).length));
    if (v && typeof v === "object") {
      const o = {};
      for (const [k, x] of Object.entries(v)) {
        const y = prune(x);
        if (k !== "hasta" && (y === "" || y == null || (Array.isArray(y) && !y.length && !KEEP.has(k)))) continue;
        o[k] = y;
      }
      return o;
    }
    return v;
  }

  async function save() {
    document.activeElement?.blur?.();
    const b = bar.querySelector(".ed-btn--primary"); b.disabled = true;
    toast("⏳ Guardando y publicando en GitHub…");
    try {
      const data = prune(P);
      const res = await api("/api/save", { data, photo });
      if (res.ok) {
        Object.keys(P).forEach((k) => delete P[k]); Object.assign(P, data);
        photo = null; setDirty(false); refresh();
        toast("✓ <b>¡Publicado!</b> En 1-2 minutos se verá en tu web.", "ok", res.log);
      } else toast("✗ <b>No se pudo publicar.</b> Tus cambios siguen aquí; inténtalo de nuevo.", "err", res.log);
    } catch { toast("✗ No hay conexión con el editor. ¿Cerraste la ventana negra de editar.bat?", "err"); }
    finally { b.disabled = false; }
  }

  // ---------- New job (moves the current one to the background) ----------
  function field(label, name, opts = {}) {
    const f = mk("div", "field"), l = mk("span", "lbl", label);
    const i = opts.long ? mk("textarea") : mk("input");
    i.name = name; if (opts.type) i.type = opts.type; if (opts.value) i.value = opts.value; if (opts.ph) i.placeholder = opts.ph;
    if (opts.long) i.rows = opts.rows || 3;
    f.append(l, i); if (opts.hint) f.append(mk("span", "hint", opts.hint));
    return f;
  }
  const pair = (...f) => { const d = mk("div", "ed-bi"); d.append(...f); return d; };

  function newJob() {
    if (dirty && !confirm("Tienes cambios sin publicar que se perderán. ¿Continuar?")) return;
    const cur = P.experiencia[0] || {}, pf = P.perfil;
    const enOf = (v) => toMd(isBi(v) ? v.en : trEs(v));
    const form = mk("form");
    form.append(
      mk("p", "ed-note", `Tu puesto actual es «${toMd(trEs(cur.cargo))} · ${toMd(trEs(cur.empresa))}». Pasará a segundo plano con la fecha de fin que indiques y el nuevo ocupará la cabecera y el primer lugar.`),
      mk("h4", "ed-section-title", "1 · Fechas"),
      pair(field("Fin del puesto actual", "fin", { type: "date" }), field("Inicio del nuevo puesto *", "inicio", { type: "date" })),
      mk("h4", "ed-section-title", "2 · Nuevo puesto"),
      pair(field("Empresa *", "empresa"), field("Puesto *", "cargo")),
      pair(field("Lugar (español)", "lugar_es", { ph: "Madrid, España" }), field("Lugar (inglés)", "lugar_en", { ph: "Madrid, Spain" })),
      field("Logo de la empresa (opcional)", "logo", { type: "file" }),
      pair(field("Proyecto / cliente (español)", "proyecto_es"), field("Proyecto / cliente (inglés)", "proyecto_en")),
      pair(field("Tareas (español) — una por línea", "tareas_es", { long: true, rows: 5 }), field("Tareas (inglés) — una por línea", "tareas_en", { long: true, rows: 5 })),
      mk("h4", "ed-section-title", "3 · Cabecera y «Sobre mí» (vienen con lo actual: revisa que no hablen del puesto anterior)"),
      pair(field("Ciudad", "ciudad", { value: toMd(trEs(pf.ciudad)) }), field("Etiquetas bajo la foto (separadas por comas)", "etiquetas_perfil", { value: (pf.etiquetas || []).map((t) => toMd(trEs(t))).join(", ") })),
      pair(field("Titular (español)", "titulo_es", { value: toMd(trEs(pf.titulo)) }), field("Titular (inglés)", "titulo_en", { value: enOf(pf.titulo) })),
      pair(field("Resumen (español)", "resumen_es", { long: true, rows: 5, value: toMd(trEs(pf.resumen)) }), field("Resumen (inglés)", "resumen_en", { long: true, rows: 5, value: enOf(pf.resumen) })),
      pair(field("Sobre mí · párrafo 1 (español)", "sobremi_es", { long: true, rows: 5, value: toMd(trEs(pf.sobreMi)) }), field("Sobre mí · párrafo 1 (inglés)", "sobremi_en", { long: true, rows: 5, value: enOf(pf.sobreMi) })),
      mk("h4", "ed-section-title", "4 · Proyecto destacado (opcional: sustituye a la tarjeta grande)"),
      pair(field("Nombre del proyecto / cliente", "proy_nombre"), field("Bandera (código país)", "proy_bandera", { ph: "es, ar, cl…" })),
      pair(field("Subtítulo (español)", "proy_sub_es"), field("Subtítulo (inglés)", "proy_sub_en")),
      pair(field("Descripción (español)", "proy_desc_es", { long: true }), field("Descripción (inglés)", "proy_desc_en", { long: true })),
      field("Etiquetas del proyecto (separadas por comas)", "proy_tags"),
    );
    form.querySelector("[name=logo]").accept = "image/png,image/jpeg";
    form.querySelector("[name=fin]").required = !cur.hasta;
    ["inicio", "empresa", "cargo"].forEach((n) => (form.querySelector(`[name=${n}]`).required = true));
    const go = btn("💾 Guardar y publicar", "ed-btn--primary", async () => {
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const body = Object.fromEntries([...fd].filter(([k]) => k !== "logo"));
      const old = [cur.empresa, ...P.proyectos.filter((p) => p.destacado).map((p) => p.nombre)].map((n) => toMd(trEs(n))).filter(Boolean);
      const texts = ["titulo_es", "titulo_en", "resumen_es", "resumen_en", "sobremi_es", "sobremi_en"].map((k) => body[k] || "").join(" ").toLowerCase();
      const left = old.filter((n) => texts.includes(n.toLowerCase()) && n.toLowerCase() !== body.empresa.trim().toLowerCase());
      if (left.length && !confirm(`Los textos todavía mencionan: ${left.join(", ")}.\n¿Publicar igualmente? (Cancelar para corregirlo)`)) return;
      const logo = fd.get("logo");
      if (logo && logo.size) {
        if (logo.size > 2e6) return alert("El logo debe pesar menos de 2 MB.");
        body.logo_b64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(logo); });
        body.logo_type = logo.type;
      }
      go.disabled = true; toast("⏳ Guardando y publicando en GitHub…");
      try {
        const res = await api("/api/new-job", body);
        if (res.ok) { setDirty(false); sessionStorage.setItem("ed-msg", "✓ <b>¡Nuevo puesto publicado!</b> En 1-2 minutos se verá en tu web."); location.reload(); }
        else toast("✗ <b>No se pudo completar.</b>", "err", res.log);
      } catch { toast("✗ No hay conexión con el editor.", "err"); }
      finally { go.disabled = false; }
    });
    openDrawer("🆕 Nuevo puesto", "Cambio de trabajo: el puesto actual pasa a segundo plano automáticamente.", form, [btn("Cancelar", "", closeDrawer), go]);
  }

  // ---------- History ----------
  async function history() {
    const box = mk("div");
    box.append(mk("p", "ed-note", "Cada publicación se guarda. Si te equivocaste, pulsa «Volver a esta versión» en la anterior al error: la web queda como estaba y se publica. Nada se pierde."));
    const list = mk("div", null, "Cargando…"); box.append(list);
    openDrawer("🕘 Historial de versiones", "Tus últimas publicaciones.", box, [btn("Cerrar", "", closeDrawer)]);
    const items = await api("/api/history");
    list.replaceChildren(...items.map((v, i) => {
      const row = mk("div", "ed-item ed-hist"), info = mk("div");
      info.append(mk("b", null, v.date), mk("br"), mk("span", null, v.msg));
      row.append(info);
      if (i === 0) row.append(mk("small", null, "Versión actual"));
      else if (!v.ok) row.append(mk("small", null, "Anterior al editor"));
      else row.append(btn("↩ Volver a esta versión", "ed-btn--sm ed-add", async () => {
        if (dirty && !confirm("Tienes cambios sin publicar que se perderán. ¿Continuar?")) return;
        if (!confirm(`La web volverá a como estaba el ${v.date}. Se publicará. ¿Continuar?`)) return;
        toast("⏳ Restaurando y publicando…");
        const res = await api("/api/restore", { hash: v.hash });
        if (res.ok) { setDirty(false); sessionStorage.setItem("ed-msg", "✓ <b>Versión restaurada y publicada.</b>"); location.reload(); }
        else toast("✗ No se pudo restaurar.", "err", res.log);
      }));
      return row;
    }));
  }

  // ---------- Bottom bar ----------
  const title = mk("span", "ed-bar__title"); title.innerHTML = "Modo <span>edición</span>";
  const help = mk("span", "ed-help", "✎ Clic en cualquier texto para editarlo · pasa el ratón por un elemento para moverlo o eliminarlo · clic en tu foto para cambiarla");
  undoBtn.disabled = true; undoBtn.title = "Deshacer el último cambio (Ctrl+Z)";
  bar.append(title, state, langLbl, help, undoBtn, btn("🆕 Nuevo puesto", "", newJob), btn("🕘 Historial", "", history), btn("💾 Guardar y publicar", "ed-btn--primary", save));
  document.body.append(bar, tb);
  $(".avatar").title = "Clic para cambiar tu foto";
  $("#years").closest("li").title = "Clic para cambiar el inicio de tu carrera (los años se calculan solos)";
  document.body.classList.add("ed-on");
  setDirty(false);
  applyLang(lang);
  const msg = sessionStorage.getItem("ed-msg");
  if (msg) { sessionStorage.removeItem("ed-msg"); toast(msg, "ok"); }
})();