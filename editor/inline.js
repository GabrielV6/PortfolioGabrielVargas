// Edit mode for the portfolio. Loaded only by the local editor (editar.bat), never on the public website.
(() => {
  "use strict";
  const P = PORTFOLIO;
  const $ = (s, r = document) => r.querySelector(s);
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (txt, cls = "", onclick) => { const b = mk("button", "ed-btn " + cls, txt); b.type = "button"; if (onclick) b.onclick = onclick; return b; };
  const api = async (url, body) => {
    const r = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
    return r.json();
  };

  // ---------- Text helpers: website stores HTML, the form shows **bold** ----------
  const decode = (s) => { const t = document.createElement("textarea"); t.innerHTML = s; return t.value; };
  const toMd = (h) => decode(String(h ?? "").replace(/<strong>(.*?)<\/strong>/g, "**$1**").replace(/<br\s*\/?>/g, " "));
  const toHtml = (s) => s.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  const isBi = (v) => v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).every((k) => k === "es" || k === "en");
  const trEs = (v) => (v == null ? "" : typeof v === "string" ? v : v.es ?? "");

  // ---------- Generic form ----------
  const RAW = new Set(["logo", "enlace", "bandera", "email", "linkedin", "whatsapp", "icono", "desde", "hasta", "inicioCarrera"]);
  const LONG = new Set(["resumen", "sobreMi", "sobreMi2", "texto", "descripcion", "intro", "tareas"]);
  const LABEL = {
    puesto: "Puesto", empresa: "Empresa", ciudad: "Ciudad", titulo: "Título", resumen: "Resumen",
    inicioCarrera: "Inicio de tu carrera (MM/AAAA)", sobreMi: "Párrafo 1", sobreMi2: "Párrafo 2", etiquetas: "Etiquetas",
    experiencia: "Puestos", cargo: "Puesto", desde: "Desde (MM/AAAA)", hasta: "Hasta (MM/AAAA)", lugar: "Lugar",
    proyecto: "Proyecto / cliente", destacado: "Destacado (resaltado)", tareas: "Tareas", logo: "Logo (ruta del archivo)",
    proyectos: "Proyectos", nombre: "Nombre", bandera: "Bandera (código de país)", subtitulo: "Subtítulo",
    descripcion: "Descripción", enlace: "Enlace (URL)", servicios: "Tarjetas de «Qué aporto»", icono: "Icono (emoji)", texto: "Texto",
    habilidades: "Grupos de habilidades", educacion: "Educación", detalle: "Detalle", idiomas: "Idiomas",
    intro: "Introducción", ubicacion: "Ubicación", email: "Email", linkedin: "LinkedIn (URL)", whatsapp: "WhatsApp (URL)",
    whatsappTexto: "Texto del enlace de WhatsApp", nota: "Nota final",
  };
  const HINT = {
    hasta: "Vacío = puesto actual («Presente»).", inicioCarrera: "Con esto se calculan los años de experiencia.",
    sobreMi: "Se calculan solos: {años}, {proyectos} y {clientes}.", sobreMi2: "Puedes usar {años}, {proyectos} y {clientes}.",
    bandera: "es, ar, cl, co, mx, de, us… Vacío = sin bandera.", destacado: "Solo uno: es el que se resalta (tarjeta grande / punto verde).",
    email: "También recibe los mensajes del formulario (hay que activarlo en FormSubmit si lo cambias).",
    logo: "Ej: assets/logos/empresa.png (o súbelo desde «Nuevo puesto»).",
  };
  const ITEM_LABEL = { experiencia: "puesto", proyectos: "proyecto", servicios: "tarjeta", habilidades: "grupo", educacion: "estudio", tareas: "tarea", etiquetas: "etiqueta" };
  const TEMPLATES = {
    experiencia: { cargo: "", empresa: "", logo: "", desde: "", hasta: null, lugar: "", proyecto: "", destacado: false, tareas: [] },
    proyectos: { nombre: "", empresa: "", destacado: false, bandera: "", subtitulo: "", descripcion: "", tareas: [], etiquetas: [], enlace: "" },
    servicios: { icono: "", titulo: "", texto: "" },
    habilidades: { titulo: "", etiquetas: [] },
    educacion: { titulo: "", detalle: "" },
  };
  const summaryOf = (o) => [o.cargo, o.empresa, o.nombre, o.titulo].filter(Boolean).map((v) => toMd(trEs(v))).slice(0, 2).join(" · ") || "(nuevo)";

  function textBox(value, long) {
    const e = long || String(value).length > 70 ? mk("textarea") : mk("input");
    if (e.tagName === "TEXTAREA") e.rows = Math.max(2, Math.ceil(String(value).length / 70));
    e.value = value;
    return e;
  }
  function renderBi(v, key) {
    const wrap = mk("div", "ed-bi");
    const es = textBox(toMd(trEs(v)), LONG.has(key)), en = textBox(toMd(isBi(v) ? v.en ?? "" : ""), LONG.has(key));
    en.placeholder = "Vacío = igual que en español";
    const a = mk("div"), b = mk("div");
    a.append(mk("span", null, "ESPAÑOL"), es); b.append(mk("span", null, "INGLÉS"), en);
    wrap.append(a, b);
    return { el: wrap, get: () => { const E = toHtml(es.value), N = toHtml(en.value); return !N || N === E ? E : { es: E, en: N }; } };
  }
  function render(v, key) {
    if (Array.isArray(v) || (v == null && TEMPLATES[key])) return renderArray(v || [], key);
    if (v && typeof v === "object" && !isBi(v)) return renderObject(v);
    if (typeof v === "boolean") {
      const c = mk("input"); c.type = "checkbox"; c.checked = v;
      return { el: c, get: () => c.checked };
    }
    if (RAW.has(key)) { const i = mk("input"); i.value = v ?? ""; return { el: i, get: () => i.value.trim() || null }; }
    return renderBi(v ?? "", key);
  }
  function renderObject(o, tplKey) {
    const obj = TEMPLATES[tplKey] ? { ...structuredClone(TEMPLATES[tplKey]), ...o } : o;
    const box = mk("div"), getters = {};
    for (const [k, val] of Object.entries(obj)) {
      const f = mk("div", "field"), r = render(val, k);
      f.append(mk("span", "lbl", LABEL[k] || k), r.el);
      if (HINT[k]) f.append(mk("span", "hint", HINT[k]));
      box.append(f); getters[k] = r.get;
    }
    return {
      el: box,
      get: () => {
        const out = {};
        for (const [k, g] of Object.entries(getters)) {
          const val = g();
          if (k !== "hasta" && (val === null || val === "" || val === false || (Array.isArray(val) && !val.length))) continue;
          out[k] = val;
        }
        return out;
      },
    };
  }
  function renderArray(arr, key) {
    const box = mk("div"), list = mk("div"), items = [];
    list.dataset.list = key;
    const isObj = !!TEMPLATES[key], noun = ITEM_LABEL[key] || "elemento";
    const add = (val, open) => {
      const it = isObj ? mk("details", "ed-item") : mk("div", "ed-row");
      const r = isObj ? renderObject(val, key) : render(val, key);
      const ctrl = mk("div", "ed-ctrl");
      const entry = { it, get: r.get };
      const move = (d) => {
        const i = items.indexOf(entry), j = i + d;
        if (j < 0 || j >= items.length) return;
        items.splice(i, 1); items.splice(j, 0, entry);
        d < 0 ? list.insertBefore(it, items[j + 1].it) : list.insertBefore(items[j - 1].it, it);
      };
      ctrl.append(
        btn("↑", "ed-btn--sm", () => move(-1)), btn("↓", "ed-btn--sm", () => move(1)),
        btn(isObj ? `✕ Eliminar ${noun}` : "✕", "ed-btn--sm ed-btn--danger", () => {
          if (!isObj || confirm(`¿Eliminar este ${noun}?`)) { items.splice(items.indexOf(entry), 1); it.remove(); }
        }),
      );
      if (isObj) { it.append(mk("summary", null, summaryOf(val)), r.el, ctrl); it.open = !!open; }
      else { const g = mk("div", "grow"); g.append(r.el); it.append(g, ctrl); }
      items.push(entry); list.append(it);
      return it;
    };
    arr.forEach((v) => add(v));
    const plus = btn(`+ Añadir ${noun}`, "ed-btn--sm ed-add", () => {
      const it = add(isObj ? structuredClone(TEMPLATES[key]) : "", true);
      it.scrollIntoView({ behavior: "smooth", block: "center" });
      it.querySelector("input, textarea")?.focus();
    });
    box.append(list, plus);
    return { el: box, get: () => items.map((e) => e.get()).filter((v) => v !== "" && !(v && typeof v === "object" && !Object.keys(v).length)) };
  }

  // ---------- Sections of the website ----------
  const keep = (obj, keys, v) => keys.forEach((k) => (k in v ? (obj[k] = v[k]) : delete obj[k]));
  const HEAD = ["puesto", "empresa", "ciudad", "titulo", "resumen", "etiquetas", "inicioCarrera"];
  const SECTIONS = [
    { sel: ".hero", title: "Cabecera", help: "Lo primero que se ve: puesto, empresa, ciudad, titular, resumen y etiquetas bajo tu foto.",
      get: () => Object.fromEntries(HEAD.map((k) => [k, P.perfil[k] ?? (k === "etiquetas" ? [] : "")])), set: (v) => keep(P.perfil, HEAD, v) },
    { sel: "#sobre-mi", title: "Sobre mí y «Qué aporto»", help: "Los dos párrafos de presentación y las tarjetas de lo que aportas.",
      get: () => ({ sobreMi: P.perfil.sobreMi ?? "", sobreMi2: P.perfil.sobreMi2 ?? "", servicios: P.servicios || [] }),
      set: (v) => { keep(P.perfil, ["sobreMi", "sobreMi2"], v); P.servicios = v.servicios || []; } },
    { sel: "#experiencia", title: "Experiencia", list: "experiencia", items: "#timeline > li",
      help: "El primer puesto es el que aparece arriba. El actual es el que tiene «Hasta» vacío. Para cambiar de trabajo usa «Nuevo puesto».",
      get: () => ({ experiencia: P.experiencia }), set: (v) => (P.experiencia = v.experiencia || []) },
    { sel: "#proyectos", title: "Proyectos", list: "proyectos", items: "#projects > article",
      help: "Marca «Destacado» en uno solo: será la tarjeta grande.",
      get: () => ({ proyectos: P.proyectos }), set: (v) => (P.proyectos = v.proyectos || []) },
    { sel: "#habilidades", title: "Habilidades y formación", help: "Grupos de etiquetas (SAP, Desarrollo, Herramientas…), estudios e idiomas.",
      get: () => ({ habilidades: P.habilidades || [], educacion: P.educacion || [], idiomas: P.idiomas ?? "" }),
      set: (v) => { P.habilidades = v.habilidades || []; P.educacion = v.educacion || []; P.idiomas = v.idiomas || ""; } },
    { sel: "#contacto", title: "Contacto", help: "Texto, ubicación y enlaces de contacto.",
      get: () => ({ ...(P.contacto || {}) }), set: (v) => (P.contacto = v) },
  ];

  // ---------- Drawer ----------
  let drawer = null;
  function closeDrawer() { drawer?.remove(); drawer = null; document.body.style.overflow = ""; }
  function openDrawer(title, help, body, footerButtons) {
    closeDrawer();
    const overlay = mk("div", "ed-overlay"), d = mk("aside", "ed-drawer");
    overlay.onclick = () => confirm("¿Cerrar sin aplicar los cambios de este panel?") && closeDrawer();
    const head = mk("header"); head.append(mk("h3", null, title)); if (help) head.append(mk("p", null, help));
    const b = mk("div", "ed-body"); b.append(body);
    const foot = mk("footer"); foot.append(...footerButtons);
    d.append(head, b, foot);
    drawer = mk("div"); drawer.append(overlay, d); document.body.append(drawer);
    document.body.style.overflow = "hidden";
    return b;
  }

  function editSection(s, itemIndex) {
    const r = renderObject(s.get());
    const note = mk("p", "ed-note", "Usa **texto** para negrita. Si dejas vacío el inglés, se usa el español.");
    const wrap = mk("div"); wrap.append(note, r.el);
    const apply = () => { s.set(r.get()); refresh(); setDirty(true); closeDrawer(); };
    const body = openDrawer(`✏️ ${s.title}`, s.help, wrap, [
      btn("Cancelar", "", closeDrawer),
      btn("Aplicar (ver en la página)", "", apply),
      btn("💾 Aplicar y publicar", "ed-btn--primary", () => { apply(); save(); }),
    ]);
    if (s.list != null && itemIndex != null) {
      const it = body.querySelectorAll(`[data-list="${s.list}"] > details`)[itemIndex];
      if (it) { it.open = true; setTimeout(() => it.scrollIntoView({ block: "start" }), 50); }
    }
  }

  // ---------- Save / publish ----------
  let dirty = false;
  const bar = mk("div", "ed-bar"), state = mk("span", "ed-state");
  function setDirty(v) { dirty = v; bar.classList.toggle("dirty", v); state.textContent = v ? "● Cambios sin publicar" : "✓ Publicado"; }
  addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  function toast(html, cls, log) {
    document.querySelector(".ed-toast")?.remove();
    const t = mk("div", "ed-toast " + (cls || "")); t.innerHTML = html;
    if (log) { const d = mk("details"); d.append(mk("summary", null, "Ver detalle"), mk("pre", null, log)); t.append(d); }
    document.body.append(t);
    if (cls === "ok") setTimeout(() => t.remove(), 7000);
    t.onclick = (e) => { if (e.target.tagName !== "SUMMARY") t.remove(); };
  }
  function refresh() { applyLang(lang); markClickable(); }

  async function save() {
    const b = bar.querySelector(".ed-btn--primary"); b.disabled = true;
    toast("⏳ Guardando y publicando en GitHub…");
    try {
      const res = await api("/api/save", { data: P });
      if (res.ok) { setDirty(false); toast("✓ <b>¡Publicado!</b> En 1-2 minutos se verá en tu web.", "ok", res.log); }
      else toast("✗ <b>No se pudo publicar.</b> Tus cambios siguen aquí; inténtalo de nuevo.", "err", res.log);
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

  // ---------- Wire everything on the page ----------
  function markClickable() {
    document.querySelectorAll("#timeline > li, #projects > article").forEach((e) => { e.classList.add("ed-clickable"); e.title = "Clic para editar"; });
  }
  SECTIONS.forEach((s) => {
    const host = $(s.sel); if (!host) return;
    host.classList.add("ed-host");
    host.append(btn(`✏️ Editar ${s.title.toLowerCase()}`, "ed-sec-btn", () => editSection(s)));
    if (s.items) {
      host.addEventListener("click", (e) => {
        const item = e.target.closest(s.items);
        if (!item || e.target.closest("a, button")) return;
        e.preventDefault();
        editSection(s, [...item.parentElement.children].indexOf(item));
      });
    }
  });

  const title = mk("span", "ed-bar__title"); title.innerHTML = "Modo <span>edición</span>";
  bar.append(title, state, btn("🆕 Nuevo puesto", "", newJob), btn("🕘 Historial", "", history), btn("💾 Guardar y publicar", "ed-btn--primary", save));
  document.body.append(bar);
  setDirty(false);
  markClickable();
  const msg = sessionStorage.getItem("ed-msg");
  if (msg) { sessionStorage.removeItem("ed-msg"); toast(msg, "ok"); }
  addEventListener("keydown", (e) => { if (e.key === "Escape" && drawer) closeDrawer(); });
})();
