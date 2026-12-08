import { esc, formatPrice, slugify, embedUrl, waLink } from "./lib/util.js";
import { STATUS, effectiveStatus, categoryName } from "./lib/catalog.js";
import { loadData } from "./lib/data.js";
import { createSupa } from "./lib/supa.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const S = {
  local: false, status: null, site: null, products: [], revision: null, saved: "", publishedSite: null,
  undo: [], lastKey: "", lastAt: 0, tab: "productos", supa: null, orders: [], waitlist: [], orderFilter: { q: "", status: "" },
  waitFilter: { product: "", status: "" }, saving: false,
};

const ORDER_STATUS = {
  pendiente: "Pendiente de revisión", contactado: "Contactado", confirmado: "Confirmado", en_preparacion: "En preparación",
  listo: "Listo para entregar", entregado: "Entregado", cancelado: "Cancelado",
};
const WAIT_STATUS = { nuevo: "Nuevo", contactado: "Contactado", cerrado: "Cerrado" };
const HEADING_FONTS = ["Fraunces", "Cormorant Garamond", "Playfair Display", "Lora", "EB Garamond"];
const BODY_FONTS = ["DM Sans", "Inter", "Work Sans", "Nunito Sans", "Karla", "Manrope"];
const COLOR_LABELS = { background: "Fondo", surface: "Tarjetas", text: "Texto", muted: "Texto suave", primary: "Principal", accent: "Acento (brillo)", highlight: "Detalle" };

// ------------------------------------------------------------------ small UI helpers
function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.toggle("err", err);
  t.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("show"), err ? 6000 : 3000);
}

// Modal confirmation with custom buttons. Resolves with the chosen value (or null).
function ask(title, text, buttons = [{ label: "Cancelar", value: null }, { label: "Aceptar", value: true, cls: "btn--primary" }], extra = "") {
  const d = $("#confirm");
  d.innerHTML = `<h3>${esc(title)}</h3><p>${esc(text)}</p>${extra}<div class="actions">${buttons.map((b, i) =>
    `<button class="btn ${b.cls || ""}" data-i="${i}">${esc(b.label)}</button>`).join("")}</div>`;
  d.showModal();
  return new Promise((resolve) => {
    d.onclick = (e) => {
      const b = e.target.closest("[data-i]");
      if (b) { d.close(); resolve(buttons[+b.dataset.i].value); }
    };
    d.oncancel = () => resolve(null);
  });
}

async function api(path, opts = {}) {
  const r = await fetch(path, opts);
  const data = await r.json().catch(() => ({ ok: false, error: `Error ${r.status}` }));
  if (!r.ok && r.status !== 409) throw new Error(data.error || data.log || `Error ${r.status}`);
  return data;
}

const money = (n, cur) => formatPrice(n, { ...(S.site?.orders || {}), ...(cur ? { currency: cur } : {}) });
const fmtDate = (iso) => new Date(iso).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
const snapshot = () => JSON.stringify({ site: S.site, products: S.products });
const isDirty = () => S.local && snapshot() !== S.saved;
const findP = (id) => S.products.find((p) => p.id === id);

// ------------------------------------------------------------------ change tracking (undo + draft)
function change(fn, key = "") {
  const now = Date.now();
  if (!(key && key === S.lastKey && now - S.lastAt < 2000)) {
    S.undo.push(snapshot());
    if (S.undo.length > 80) S.undo.shift();
  }
  S.lastKey = key; S.lastAt = now;
  fn();
  afterChange();
}

function afterChange(rerender = true) {
  const dirty = isDirty();
  const bar = $("#savebar");
  bar.classList.toggle("dirty", dirty);
  $("#save-state").textContent = S.saving ? "Guardando…" : dirty ? "● Cambios sin publicar" :
    S.status?.pending ? "Guardado en tu computadora, pendiente de publicar" : "Todo publicado";
  $("#save").disabled = !dirty || S.saving;
  $("#undo").disabled = !S.undo.length;
  if (dirty) localStorage.setItem("fragmento-admin-draft", JSON.stringify({ baseRevision: S.revision, site: S.site, products: S.products }));
  else localStorage.removeItem("fragmento-admin-draft");
  if (rerender) {
    if (S.tab === "productos") renderProducts();
    if (S.tab === "marca") $("#brand-name").textContent = S.site.brand.name;
  }
}

function undo() {
  const prev = S.undo.pop();
  if (!prev) return;
  ({ site: S.site, products: S.products } = JSON.parse(prev));
  S.lastKey = "";
  afterChange();
  if (S.tab === "marca") renderSettings();
  if ($("#editor").open && $("#editor").dataset.kind === "product") {
    const p = findP($("#editor").dataset.id);
    p ? openProductEditor(p.id) : $("#editor").close();
  }
}

// ------------------------------------------------------------------ tabs
function showTab(tab) {
  S.tab = tab;
  $$(".tabs [data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === tab));
  $$("[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== tab; });
  $("#savebar").hidden = !S.local || !["productos", "marca", "historial"].includes(tab);
  if (tab === "productos") renderProducts();
  if (tab === "marca") renderSettings();
  if (tab === "historial") renderHistory();
  if (tab === "pedidos") renderOrders();
  if (tab === "espera") renderWaitlist();
}

function renderLocalOnly() {
  if (S.local) return;
  $$("[data-needs-local]").forEach((el) => {
    el.innerHTML = `<div class="notice notice--info"><h3>Esta sección se usa desde tu computadora</h3>
      <p>Para cambiar productos, precios, fotos o la configuración de la tienda, abrí el panel con un doble clic en
      <b>Abrir panel Fragmento.bat</b> (carpeta <code>Gabriel IA\\Fragmento</code>). Así los cambios se publican de forma segura en GitHub.</p>
      <p class="small muted">Desde aquí (online) podés gestionar <b>Pedidos</b> y la <b>Lista de espera</b>.</p></div>`;
  });
}

// ------------------------------------------------------------------ products list
function renderProducts() {
  if (!S.local) return;
  const q = $("#p-search").value.trim().toLowerCase();
  const f = $("#p-filter").value;
  const list = S.products.filter((p) => {
    if (f === "archived" ? !p.archived : p.archived) return false;
    if (["available", "sold_out", "disabled"].includes(f) && p.status !== f) return false;
    return !q || p.name.toLowerCase().includes(q) || categoryName(S.site, p.category).toLowerCase().includes(q);
  });
  const draggable = !q && f === "active";
  $("#plist").innerHTML = list.length ? list.map((p) => {
    const img = (p.media || []).find((m) => m.type === "image");
    const eff = effectiveStatus(p);
    return `<li class="prow" data-id="${esc(p.id)}" draggable="${draggable}">
      <span class="handle" title="${draggable ? "Arrastrar para ordenar" : "Quitá el filtro para ordenar"}">${draggable ? "⠿" : ""}</span>
      ${img ? `<img class="pthumb" src="../${esc(img.src)}" alt="" />` : `<span class="pthumb">sin foto</span>`}
      <div class="pname"><b>${esc(p.name)}${p.featured ? `<span class="tag tag--feat">★ destacado</span>` : ""}${p.archived ? `<span class="tag">archivado</span>` : ""}</b>
        <span>${esc(categoryName(S.site, p.category) || "Sin categoría")} · ${p.stock == null ? "sin control de stock" : `stock: ${p.stock}`}${eff !== p.status ? " · se muestra AGOTADO (stock 0)" : ""}</span></div>
      <label class="price-in"><span class="muted">$</span><input type="number" min="0" step="1" value="${p.price}" data-act="price" aria-label="Precio de ${esc(p.name)}" /></label>
      <select class="stsel st" data-act="status" data-v="${p.status}" aria-label="Estado de ${esc(p.name)}">
        ${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${p.status === k ? "selected" : ""}>${v.label}</option>`).join("")}</select>
      <div class="ractions">
        <button class="btn btn--sm" data-act="edit">Editar</button>
        <button class="icon" data-act="up" title="Subir">↑</button><button class="icon" data-act="down" title="Bajar">↓</button>
        <button class="icon" data-act="more" title="Más opciones">⋯</button>
      </div></li>`;
  }).join("") : `<li class="empty">${S.products.length ? "No hay productos con este filtro." : "Todavía no hay productos. Pulsá «＋ Nuevo producto»."}</li>`;
}

function move(id, delta) {
  const i = S.products.findIndex((p) => p.id === id);
  const j = i + delta;
  if (j < 0 || j >= S.products.length) return;
  change(() => { const [p] = S.products.splice(i, 1); S.products.splice(j, 0, p); });
}

function uniqueId(name) {
  const base = slugify(name);
  let id = base, n = 2;
  while (findP(id)) id = `${base}-${n++}`.slice(0, 60);
  return id;
}

function newProduct() {
  const p = {
    id: uniqueId("nueva-pieza"), name: "Nueva pieza", category: S.site.categories[0]?.id || "", price: 0, status: "disabled",
    archived: false, stock: 1, featured: false, description: "", features: [], media: [],
  };
  change(() => S.products.unshift(p));
  $("#p-filter").value = "active";
  openProductEditor(p.id, true);
}

async function moreActions(p) {
  const choice = await ask(p.name, "¿Qué querés hacer con este producto?", [
    { label: "Duplicar", value: "dup" },
    { label: p.archived ? "Sacar del archivo" : "Archivar", value: "arch" },
    { label: "Eliminar", value: "del", cls: "btn--danger" },
    { label: "Cancelar", value: null },
  ]);
  if (choice === "dup") {
    const copy = { ...structuredClone(p), id: uniqueId(p.name + " copia"), name: p.name + " (copia)", status: "disabled", featured: false };
    change(() => S.products.splice(S.products.indexOf(p) + 1, 0, copy));
    toast("Copia creada (desactivada). Editala y activala cuando quieras.");
  } else if (choice === "arch") {
    change(() => { p.archived = !p.archived; if (p.archived) p.status = "disabled"; });
    toast(p.archived ? "Archivado: no se ve en la tienda. Lo encontrás en el filtro «Archivados»." : "Producto recuperado (desactivado). Activalo cuando quieras.");
  } else if (choice === "del") {
    const ok = await ask("Eliminar producto", `Se eliminará «${p.name}» con sus fotos y videos.\nSi solo querés ocultarlo, usá «Archivar».\n(Podés recuperarlo desde Historial.)`,
      [{ label: "Cancelar", value: null }, { label: "Eliminar", value: true, cls: "btn--danger" }]);
    if (ok) change(() => S.products.splice(S.products.indexOf(p), 1));
  }
}

function bindProducts() {
  $("#p-new").addEventListener("click", newProduct);
  $("#p-search").addEventListener("input", renderProducts);
  $("#p-filter").addEventListener("change", renderProducts);
  const list = $("#plist");
  list.addEventListener("click", (e) => {
    const row = e.target.closest(".prow");
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (!row || !act) return;
    const p = findP(row.dataset.id);
    if (act === "edit") openProductEditor(p.id);
    if (act === "up") move(p.id, -1);
    if (act === "down") move(p.id, 1);
    if (act === "more") moreActions(p);
  });
  list.addEventListener("change", (e) => {
    const row = e.target.closest(".prow");
    const p = row && findP(row.dataset.id);
    if (!p) return;
    if (e.target.dataset.act === "price") {
      const v = Number(e.target.value);
      if (!(v >= 0)) return toast("Precio no válido.", true);
      change(() => { p.price = v; });
      toast(`Precio actualizado: ${money(v)}`);
    }
    if (e.target.dataset.act === "status") {
      change(() => { p.status = e.target.value; if (p.status === "available" && p.stock === 0) p.stock = null; });
      toast(`«${p.name}»: ${STATUS[p.status].label}`);
    }
  });
  // drag & drop ordering
  let dragId = null;
  list.addEventListener("dragstart", (e) => {
    const row = e.target.closest(".prow");
    if (!row || row.getAttribute("draggable") !== "true") return e.preventDefault();
    dragId = row.dataset.id; row.classList.add("dragging"); e.dataTransfer.effectAllowed = "move";
  });
  list.addEventListener("dragover", (e) => {
    const row = e.target.closest(".prow");
    if (!dragId || !row) return;
    e.preventDefault();
    $$(".prow.over").forEach((r) => r.classList.remove("over"));
    row.classList.add("over");
  });
  list.addEventListener("drop", (e) => {
    e.preventDefault();
    const row = e.target.closest(".prow");
    if (dragId && row && row.dataset.id !== dragId) {
      change(() => {
        const from = S.products.findIndex((p) => p.id === dragId);
        const [p] = S.products.splice(from, 1);
        S.products.splice(S.products.findIndex((x) => x.id === row.dataset.id), 0, p);
      });
    }
  });
  list.addEventListener("dragend", () => { dragId = null; renderProducts(); });
}

// ------------------------------------------------------------------ product editor
function openProductEditor(id, isNew = false) {
  const p = findP(id);
  const d = $("#editor");
  d.dataset.kind = "product";
  d.dataset.id = id;
  const cats = S.site.categories.map((c) => `<option value="${esc(c.id)}" ${c.id === p.category ? "selected" : ""}>${esc(c.name)}</option>`).join("");
  d.innerHTML = `
    <div class="sheet__head"><h2 id="ed-title">${isNew ? "Nuevo producto" : "Editar producto"}</h2><button class="btn btn--primary" data-close>Listo</button></div>
    <div class="sheet__body" id="ed-body">
      <label class="fld"><span>Nombre</span><input type="text" name="name" maxlength="120" value="${esc(p.name)}" /></label>
      <div class="row3">
        <label class="fld"><span>Precio</span><input type="number" name="price" min="0" step="1" value="${p.price}" /></label>
        <label class="fld"><span>Categoría</span><select name="category"><option value="">Sin categoría</option>${cats}</select>
          <small>Se crean en «Marca y ajustes».</small></label>
        <label class="fld"><span>Stock</span><input type="number" name="stock" min="0" step="1" value="${p.stock ?? ""}" placeholder="sin control" />
          <small>Vacío = sin control. En 0 se muestra AGOTADO.</small></label>
      </div>
      <div class="fld"><span>Estado en la tienda</span>
        <div class="choices">${Object.entries({ available: "Se ve y se puede pedir.", sold_out: "Se ve con etiqueta AGOTADO y se puede pedir aviso.", disabled: "No se ve en la tienda. No se pierde nada." })
          .map(([k, txt]) => `<label class="choice"><input type="radio" name="status" value="${k}" ${p.status === k ? "checked" : ""} /><b>${STATUS[k].label}</b>${txt}</label>`).join("")}</div></div>
      <label class="check"><input type="checkbox" name="featured" ${p.featured ? "checked" : ""} /> Destacado (su foto puede usarse en la portada)</label>
      <label class="fld"><span>Descripción</span><textarea name="description" rows="5" maxlength="4000">${esc(p.description)}</textarea>
        <small>Dejá una línea en blanco para separar párrafos.</small></label>
      <label class="fld"><span>Características</span><textarea name="features" rows="4" placeholder="Una por línea. Ej.: Capacidad 300 ml">${esc((p.features || []).join("\n"))}</textarea></label>
      <div class="fld"><span>Fotos y videos</span><small>La primera foto es la portada. Las fotos se optimizan solas al subirlas.</small>
        <div class="media" id="ed-media"></div>
        <div class="madd">
          <span class="btn file-btn">📷 Agregar fotos<input type="file" accept="image/*" multiple id="ed-photos" /></span>
          <span class="btn file-btn">🎬 Agregar video (archivo)<input type="file" accept="video/mp4,video/quicktime,video/webm" id="ed-video" /></span>
          <button class="btn" id="ed-embed">🔗 Video de YouTube/Vimeo</button>
        </div></div>
      <details class="adv"><summary>Avanzado</summary>
        <label class="fld" style="margin-top:.6rem"><span>Identificador en la web</span><input type="text" value="${esc(p.id)}" disabled />
        <small>Se usa en el enlace de la pieza (…#pieza/${esc(p.id)}).</small></label></details>
    </div>`;
  renderMedia(p);
  if (!d.open) d.showModal();
  const body = $("#ed-body");
  body.addEventListener("input", (e) => {
    const t = e.target, n = t.name;
    if (!n) return;
    change(() => {
      if (n === "name") {
        p.name = t.value;
        // Until it is first published, a new product's web address follows its name
        if (!JSON.parse(S.saved).products.some((x) => x.id === p.id)) {
          p.id = "";
          p.id = uniqueId(t.value);
          d.dataset.id = p.id;
        }
      }
      if (n === "price") p.price = Math.max(0, Number(t.value) || 0);
      if (n === "stock") p.stock = t.value === "" ? null : Math.max(0, Math.floor(Number(t.value)) || 0);
      if (n === "category") p.category = t.value;
      if (n === "status") p.status = t.value;
      if (n === "featured") p.featured = t.checked;
      if (n === "description") p.description = t.value;
      if (n === "features") p.features = t.value.split("\n").map((x) => x.trim()).filter(Boolean);
    }, `${p.id}:${n}`);
  });
  $("#ed-photos").addEventListener("change", (e) => addPhotos(p, [...e.target.files]));
  $("#ed-video").addEventListener("change", (e) => addVideo(p, e.target.files[0]));
  $("#ed-embed").addEventListener("click", () => {
    const url = prompt("Pegá el enlace del video de YouTube o Vimeo:");
    if (!url) return;
    if (!embedUrl(url)) return toast("Ese enlace no es de YouTube ni de Vimeo.", true);
    change(() => p.media.push({ type: "embed", url: url.trim() }));
    renderMedia(p);
  });
}

function renderMedia(p) {
  const box = $("#ed-media");
  if (!box) return;
  const firstImg = p.media.findIndex((m) => m.type === "image");
  box.innerHTML = p.media.map((m, i) => `<div class="mtile">
      ${m.type === "image" ? `<img src="../${esc(m.src)}" alt="" />` : m.type === "video" ? `<video src="../${esc(m.src)}" muted preload="metadata"></video>` : `<div class="embed">🔗 ${esc(m.url)}</div>`}
      ${i === firstImg ? `<span class="cover">Portada</span>` : ""}
      <div class="mtools"><button data-m="left" data-i="${i}" title="Mover a la izquierda">◀</button>
      <button data-m="del" data-i="${i}" title="Quitar">🗑</button><button data-m="right" data-i="${i}" title="Mover a la derecha">▶</button></div></div>`).join("")
    || `<div class="muted small">Todavía no hay fotos.</div>`;
  box.onclick = (e) => {
    const b = e.target.closest("[data-m]");
    if (!b) return;
    const i = +b.dataset.i;
    change(() => {
      if (b.dataset.m === "del") p.media.splice(i, 1);
      const j = b.dataset.m === "left" ? i - 1 : b.dataset.m === "right" ? i + 1 : -1;
      if (j >= 0 && j < p.media.length) [p.media[i], p.media[j]] = [p.media[j], p.media[i]];
    });
    renderMedia(p);
  };
}

async function resizeImage(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  let blob = await new Promise((r) => c.toBlob(r, "image/webp", 0.85));
  if (!blob || blob.type !== "image/webp") blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.86));
  return blob;
}

async function upload(blob, kind, folder, name) {
  const r = await api(`/api/upload?kind=${kind}&folder=${folder}&name=${encodeURIComponent(name)}`, { method: "POST", body: blob });
  if (!r.ok) throw new Error(r.error);
  return r.path;
}

async function addPhotos(p, files) {
  const box = $("#ed-media");
  for (const f of files) {
    const tile = document.createElement("div");
    tile.className = "mtile uploading"; tile.textContent = "Subiendo…";
    box.appendChild(tile);
    try {
      const blob = await resizeImage(f);
      const path = await upload(blob, "image", "products", p.id);
      change(() => p.media.push({ type: "image", src: path, alt: "" }));
    } catch (e) {
      toast(`No se pudo subir ${f.name}: ${e.message}`, true);
    }
    renderMedia(p);
  }
}

async function addVideo(p, f) {
  if (!f) return;
  if (f.size > 40 * 1024 * 1024) return toast("El video supera 40 MB. Subilo a YouTube y agregá el enlace.", true);
  toast("Subiendo video…");
  try {
    const path = await upload(f, "video", "products", p.id);
    change(() => p.media.push({ type: "video", src: path }));
    renderMedia(p);
  } catch (e) { toast(e.message, true); }
}

// ------------------------------------------------------------------ settings (brand, contact, orders, backend)
function renderSettings() {
  if (!S.local) return;
  const s = S.site;
  const opt = (list, v) => [...new Set([v, ...list])].map((f) => `<option ${f === v ? "selected" : ""}>${esc(f)}</option>`).join("");
  const imgPick = (key, label, hint) => `<div class="fld"><span>${label}</span><div class="imgpick">
      ${s.brand[key] ? `<img src="../${esc(s.brand[key])}" alt="" />` : `<span class="muted small">Sin imagen</span>`}
      <span class="btn file-btn">Cambiar<input type="file" accept="image/*" data-img="${key}" /></span>
      ${s.brand[key] ? `<button type="button" class="btn btn--ghost" data-clear="${key}">Quitar</button>` : ""}</div><small>${hint}</small></div>`;
  $("#site-form").innerHTML = `
    <fieldset><legend>Marca</legend>
      <div class="row2"><label class="fld"><span>Nombre</span><input type="text" data-k="brand.name" maxlength="60" value="${esc(s.brand.name)}" /></label>
      <label class="fld"><span>Ciudad</span><input type="text" data-k="contact.city" maxlength="80" value="${esc(s.contact.city)}" /></label></div>
      <label class="fld"><span>Frase principal (portada)</span><input type="text" data-k="brand.tagline" maxlength="140" value="${esc(s.brand.tagline)}" /></label>
      <label class="fld"><span>Subtítulo</span><textarea data-k="brand.subtitle" rows="2" maxlength="300">${esc(s.brand.subtitle)}</textarea></label>
      <label class="fld"><span>Presentación del taller</span><textarea data-k="brand.about" rows="6" maxlength="3000">${esc(s.brand.about)}</textarea></label>
      <div class="row2">${imgPick("logo", "Logo", "PNG, JPG, WEBP. Idealmente con fondo transparente.")}
      ${imgPick("heroImage", "Foto de portada", "Si no elegís una, se usa la foto de un producto destacado.")}</div>
      <label class="check"><input type="checkbox" data-k="brand.showNameNextToLogo" ${s.brand.showNameNextToLogo ? "checked" : ""} /> Mostrar el nombre junto al logo</label>
    </fieldset>
    <fieldset><legend>Colores y tipografías</legend>
      <div class="colors">${Object.entries(COLOR_LABELS).map(([k, l]) => `<label><input type="color" data-k="theme.colors.${k}" value="${esc(s.theme.colors[k])}" />${l}</label>`).join("")}</div>
      <div class="row2"><label class="fld"><span>Títulos</span><select data-k="theme.fonts.heading">${opt(HEADING_FONTS, s.theme.fonts.heading)}</select></label>
      <label class="fld"><span>Textos</span><select data-k="theme.fonts.body">${opt(BODY_FONTS, s.theme.fonts.body)}</select></label></div>
    </fieldset>
    <fieldset><legend>Contacto público</legend>
      <label class="fld"><span>Instagram</span><input type="url" data-k="contact.instagram" value="${esc(s.contact.instagram)}" placeholder="https://www.instagram.com/…" /></label>
      <div class="row2"><label class="fld"><span>WhatsApp comercial (opcional)</span><input type="text" data-k="contact.whatsapp" value="${esc(s.contact.whatsapp)}" placeholder="+54 9 11 …" />
        <small>Si lo completás, se muestra en la web.</small></label>
      <label class="fld"><span>Email público (opcional)</span><input type="email" data-k="contact.email" value="${esc(s.contact.email)}" />
        <small>Si lo completás, se muestra en la web.</small></label></div>
      <label class="fld"><span>Envíos y retiro</span><textarea data-k="contact.deliveryInfo" rows="2" maxlength="400">${esc(s.contact.deliveryInfo)}</textarea></label>
    </fieldset>
    <fieldset><legend>Categorías</legend>
      <div class="cats">${s.categories.map((c, i) => {
        const used = S.products.filter((p) => p.category === c.id).length;
        return `<div class="cat"><input type="text" data-cat="${i}" value="${esc(c.name)}" maxlength="60" aria-label="Nombre de la categoría" />
          <span class="muted small">${used} producto${used === 1 ? "" : "s"}</span>
          <span><button type="button" class="icon" data-catmove="${i}:-1" title="Subir">↑</button><button type="button" class="icon" data-catmove="${i}:1" title="Bajar">↓</button></span>
          <button type="button" class="icon" data-catdel="${i}" title="Eliminar">🗑</button></div>`;
      }).join("")}</div>
      <div><button type="button" class="btn" id="cat-add">＋ Nueva categoría</button></div>
    </fieldset>
    <fieldset><legend>Pedidos</legend>
      <div class="row3"><label class="fld"><span>Moneda</span><input type="text" data-k="orders.currency" maxlength="3" value="${esc(s.orders.currency)}" /></label>
      <label class="fld"><span>Máx. unidades por pieza</span><input type="number" min="1" max="99" data-k="orders.maxQtyPerItem" data-num value="${s.orders.maxQtyPerItem}" /></label>
      <label class="fld"><span>Máx. piezas distintas</span><input type="number" min="1" max="50" data-k="orders.maxDistinctItems" data-num value="${s.orders.maxDistinctItems}" /></label></div>
      <label class="fld"><span>Mensaje al confirmar la solicitud</span><textarea data-k="orders.confirmationMessage" rows="3" maxlength="800">${esc(s.orders.confirmationMessage)}</textarea></label>
      <label class="fld"><span>Nota de privacidad</span><textarea data-k="orders.privacyNote" rows="2" maxlength="400">${esc(s.orders.privacyNote)}</textarea></label>
    </fieldset>
    <fieldset><legend>Conexión de pedidos online (técnico)</legend>
      <p class="small muted" style="margin:0">Se completa una sola vez al activar Supabase (ver README). Nunca pegues aquí claves secretas: solo la clave pública.</p>
      <label class="fld"><span>URL de la función de pedidos</span><input type="url" data-k="backend.apiUrl" value="${esc(s.backend.apiUrl)}" placeholder="https://xxxx.supabase.co/functions/v1/fragmento-api" /></label>
      <div class="row2"><label class="fld"><span>URL de Supabase</span><input type="url" data-k="backend.supabaseUrl" value="${esc(s.backend.supabaseUrl)}" placeholder="https://xxxx.supabase.co" /></label>
      <label class="fld"><span>Clave pública (anon / publishable)</span><input type="text" data-k="backend.supabaseAnonKey" value="${esc(s.backend.supabaseAnonKey)}" /></label></div>
      <label class="fld"><span>Clave de sitio Cloudflare Turnstile (opcional, anti-spam)</span><input type="text" data-k="backend.turnstileSiteKey" value="${esc(s.backend.turnstileSiteKey)}" /></label>
    </fieldset>`;
}

function setPath(obj, path, value) {
  const keys = path.split(".");
  const last = keys.pop();
  keys.reduce((o, k) => o[k], obj)[last] = value;
}

function bindSettings() {
  const form = $("#site-form");
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.k) {
      const v = t.type === "checkbox" ? t.checked : t.dataset.num !== undefined ? Math.round(Number(t.value)) || 1 : t.type === "color" ? t.value : t.value;
      change(() => setPath(S.site, t.dataset.k, t.dataset.k === "orders.currency" ? v.toUpperCase() : v), t.dataset.k);
    }
    if (t.dataset.cat !== undefined) change(() => { S.site.categories[+t.dataset.cat].name = t.value; }, "cat" + t.dataset.cat);
  });
  form.addEventListener("change", async (e) => {
    const key = e.target.dataset.img;
    if (!key || !e.target.files[0]) return;
    try {
      const blob = await resizeImage(e.target.files[0]);
      const path = await upload(blob, "image", "site", key);
      change(() => { S.site.brand[key] = path; });
      renderSettings();
    } catch (err) { toast(err.message, true); }
  });
  form.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.clear) { change(() => { S.site.brand[b.dataset.clear] = ""; }); renderSettings(); }
    if (b.id === "cat-add") {
      const name = prompt("Nombre de la nueva categoría:");
      if (!name?.trim()) return;
      let id = slugify(name), n = 2;
      while (S.site.categories.some((c) => c.id === id)) id = `${slugify(name)}-${n++}`;
      change(() => S.site.categories.push({ id, name: name.trim() }));
      renderSettings();
    }
    if (b.dataset.catdel !== undefined) {
      const c = S.site.categories[+b.dataset.catdel];
      const used = S.products.filter((p) => p.category === c.id);
      if (used.length && !(await ask("Eliminar categoría", `«${c.name}» tiene ${used.length} producto(s). Quedarán «Sin categoría».`))) return;
      change(() => { S.site.categories.splice(+b.dataset.catdel, 1); used.forEach((p) => { p.category = ""; }); });
      renderSettings();
    }
    if (b.dataset.catmove) {
      const [i, d] = b.dataset.catmove.split(":").map(Number);
      const j = i + d;
      if (j < 0 || j >= S.site.categories.length) return;
      change(() => { const c = S.site.categories; [c[i], c[j]] = [c[j], c[i]]; });
      renderSettings();
    }
  });
}

// ------------------------------------------------------------------ save / publish / history
function describeChanges() {
  const before = JSON.parse(S.saved);
  const old = new Map(before.products.map((p) => [p.id, JSON.stringify(p)]));
  const now = new Map(S.products.map((p) => [p.id, JSON.stringify(p)]));
  const added = [...now.keys()].filter((k) => !old.has(k)).length;
  const removed = [...old.keys()].filter((k) => !now.has(k)).length;
  const edited = [...now.keys()].filter((k) => old.has(k) && old.get(k) !== now.get(k)).length;
  const parts = [];
  if (added) parts.push(`${added} producto(s) nuevo(s)`);
  if (edited) parts.push(`${edited} producto(s) modificado(s)`);
  if (removed) parts.push(`${removed} producto(s) eliminado(s)`);
  if (!parts.length && before.products.map((p) => p.id).join() !== S.products.map((p) => p.id).join()) parts.push("orden del catálogo");
  if (JSON.stringify(before.site) !== JSON.stringify(S.site)) parts.push("marca y ajustes");
  return "Fragmento: " + (parts.join(", ") || "actualización");
}

async function save(force = false) {
  if (S.saving) return;
  S.saving = true;
  afterChange(false);
  $("#save").textContent = "Publicando…";
  try {
    const res = await api("/api/save", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ site: S.site, products: S.products, baseRevision: S.revision, message: describeChanges(), force }),
    });
    if (res.conflict) {
      S.saving = false;
      const choice = await ask("Hay cambios más nuevos",
        "Alguien guardó cambios desde otra ventana u otro ordenador después de que abriste el panel.",
        [{ label: "Cancelar", value: null }, { label: "Descartar mis cambios y cargar lo nuevo", value: "reload" },
          { label: "Publicar mis cambios igualmente", value: "force", cls: "btn--primary" }]);
      if (choice === "reload") { localStorage.removeItem("fragmento-admin-draft"); location.reload(); }
      if (choice === "force") return save(true);
      return;
    }
    S.revision = res.revision;
    S.saved = snapshot();
    S.publishedSite = structuredClone(S.site);
    S.status = { ...(S.status || {}), pending: res.published ? res.pending : Math.max(1, res.pending || 0) };
    if (res.published) toast("✔ Publicado. La tienda se actualiza en 1-2 minutos.");
    else await ask("Guardado, pero sin publicar", "Los cambios quedaron guardados en tu computadora, pero no se pudieron subir a GitHub (¿sin internet?).\nVolvé a intentarlo desde «Historial → Publicar ahora».",
      [{ label: "Entendido", value: true, cls: "btn--primary" }], `<pre class="log">${esc(res.log)}</pre>`);
  } catch (e) {
    toast("No se pudo guardar: " + e.message, true);
  } finally {
    S.saving = false;
    $("#save").textContent = "💾 Guardar y publicar";
    afterChange();
  }
}

async function renderHistory() {
  if (!S.local) return;
  const box = $("#history");
  box.innerHTML = `<p class="muted">Cargando…</p>`;
  try {
    const [h, st] = await Promise.all([api("/api/history"), api("/api/status")]);
    S.status = st;
    afterChange(false);
    box.innerHTML = `
      ${st.pending ? `<div class="notice" style="margin-bottom:1rem"><b>Hay ${st.pending} cambio(s) guardado(s) que todavía no se publicaron.</b>
        <button class="btn btn--primary" id="h-publish" style="margin-left:.6rem">Publicar ahora</button></div>` : ""}
      <h2>Versiones publicadas</h2>
      <p class="hint">Cada vez que guardás se crea una versión. Si algo salió mal, podés volver a cualquier versión anterior (también recupera las fotos borradas).</p>
      <ul class="hlist">${h.items.map((it, i) => `<li><span>${esc(it.date)}</span><span class="msg">${esc(it.msg)}${i === 0 ? ` <span class="tag">actual</span>` : ""}</span>
        <button class="btn btn--sm" data-hprev="${esc(it.hash)}">Ver</button>
        ${i === 0 ? "" : `<button class="btn btn--sm" data-hrestore="${esc(it.hash)}">↩ Volver a esta versión</button>`}</li>`).join("") || `<li>Todavía no hay versiones.</li>`}</ul>`;
  } catch (e) {
    box.innerHTML = `<div class="notice">${esc(e.message)}</div>`;
  }
}

function bindHistory() {
  $("#history").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "h-publish") {
      b.disabled = true;
      const r = await api("/api/publish", { method: "POST" }).catch((err) => ({ ok: false, log: err.message }));
      toast(r.ok ? "✔ Publicado." : "No se pudo publicar: " + r.log, !r.ok);
      renderHistory();
    }
    if (b.dataset.hprev) {
      const v = await api(`/api/version?hash=${b.dataset.hprev}`);
      localStorage.setItem("fragmento-preview", JSON.stringify({ site: v.site, products: v.products }));
      window.open("/?preview=1", "_blank");
    }
    if (b.dataset.hrestore) {
      if (isDirty() && !(await ask("Cambios sin publicar", "Tenés cambios sin publicar que se perderán. ¿Continuar?"))) return;
      if (!(await ask("Volver a esta versión", "La tienda volverá a como estaba en esa versión y se publicará. No se pierde nada: la versión actual queda en el historial."))) return;
      b.disabled = true;
      try {
        const r = await api("/api/restore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hash: b.dataset.hrestore }) });
        if (!r.ok) throw new Error(r.log || r.error);
        localStorage.removeItem("fragmento-admin-draft");
        toast(r.published ? "✔ Versión restaurada y publicada." : "Versión restaurada (pendiente de publicar).");
        await loadLocal();
        renderHistory();
      } catch (err) { toast(err.message, true); b.disabled = false; }
    }
  });
}

// ------------------------------------------------------------------ orders (Supabase)
function backendSite() { return S.publishedSite || S.site; }

function supaReady() {
  const b = backendSite()?.backend || {};
  if (!b.supabaseUrl || !b.supabaseAnonKey) return false;
  if (!S.supa) S.supa = createSupa({ url: b.supabaseUrl, key: b.supabaseAnonKey });
  return true;
}

function notConfigured(box) {
  box.innerHTML = `<div class="notice notice--info"><h3>Los pedidos online todavía no están activados</h3>
    <p>Mientras tanto, la tienda permite a los clientes enviar su pedido por Instagram (resumen copiado automáticamente).</p>
    <p>Para activarlos hay que crear la base de datos gratuita en Supabase y completar «Conexión de pedidos online» en <b>Marca y ajustes</b>.
    Los pasos están en <code>fragmento/README.md</code> → «Activar pedidos online».</p></div>`;
}

function loginForm(box, after) {
  box.innerHTML = `<form class="card login" id="login">
    <h2>Iniciar sesión</h2><p class="muted small" style="margin:0">Con el email y la contraseña de administradora de Supabase.</p>
    <label class="fld"><span>Email</span><input type="email" name="email" autocomplete="username" required /></label>
    <label class="fld"><span>Contraseña</span><input type="password" name="password" autocomplete="current-password" required /></label>
    <button class="btn btn--primary">Entrar</button><p class="small" id="login-err" style="color:var(--danger);margin:0"></p></form>`;
  $("#login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      await S.supa.signIn(f.get("email"), f.get("password"));
      const admins = await S.supa.rest("admins?select=user_id");
      if (!admins.length) { await S.supa.signOut(); throw new Error("Este usuario no tiene permiso de administradora (falta en la tabla admins)."); }
      after();
    } catch (err) { $("#login-err").textContent = err.message; }
  });
}

function guard(box, fn) {
  if (!supaReady()) return notConfigured(box);
  if (!S.supa.user) return loginForm(box, fn);
  return fn().catch((e) => {
    if (e.auth) return loginForm(box, fn);
    box.innerHTML = `<div class="notice">No se pudieron cargar los datos: ${esc(e.message)} <button class="btn btn--sm" id="retry">Reintentar</button></div>`;
    $("#retry").onclick = fn;
  });
}

function sessionBar() {
  return `<span class="muted small">Sesión: ${esc(S.supa.user?.email || "")} · <a href="#" data-logout>Cerrar sesión</a></span>`;
}

async function loadOrders() {
  S.orders = await S.supa.rest("orders?select=*&order=created_at.desc&limit=1000");
  const pend = S.orders.filter((o) => o.status === "pendiente").length;
  $("#count-orders").textContent = pend; $("#count-orders").hidden = !pend;
}

async function loadWaitlist() {
  S.waitlist = await S.supa.rest("waitlist?select=*&order=created_at.desc&limit=1000");
  const n = S.waitlist.filter((w) => w.status === "nuevo").length;
  $("#count-wait").textContent = n; $("#count-wait").hidden = !n;
}

function renderOrders() {
  const box = $("#orders");
  guard(box, async () => {
    if (!box.dataset.loaded) box.innerHTML = `<p class="muted">Cargando pedidos…</p>`;
    await loadOrders();
    box.dataset.loaded = "1";
    drawOrders();
    const m = location.hash.match(/^#pedido=(.+)$/);
    if (m) { const o = S.orders.find((x) => x.order_number === decodeURIComponent(m[1])); if (o) openOrder(o.id); }
  });
}

function drawOrders() {
  const box = $("#orders");
  const { q, status } = S.orderFilter;
  const ql = q.toLowerCase();
  const list = S.orders.filter((o) => (!status || o.status === status) &&
    (!ql || o.order_number.toLowerCase().includes(ql) || o.customer_name.toLowerCase().includes(ql) || (o.customer_phone || "").includes(ql)));
  box.innerHTML = `<div class="toolbar" style="margin-bottom:1rem">
      <input type="search" id="o-q" placeholder="Buscar por nº de orden, nombre o teléfono…" value="${esc(q)}" />
      <select id="o-status"><option value="">Todos los estados</option>${Object.entries(ORDER_STATUS).map(([k, v]) => `<option value="${k}" ${k === status ? "selected" : ""}>${v}</option>`).join("")}</select>
      <button class="btn" data-refresh>↻ Actualizar</button><button class="btn" data-export="orders">⬇ Copia (CSV)</button></div>
    <p class="hint">${sessionBar()}</p>
    ${list.length ? `<table class="olist"><thead><tr><th>Orden</th><th>Fecha</th><th>Cliente</th><th class="hide-sm">Productos</th><th>Importe</th><th>Estado</th></tr></thead><tbody>
      ${list.map((o) => `<tr data-oid="${esc(o.id)}" class="${o.status === "pendiente" ? "is-new" : ""}"><td><b>${esc(o.order_number)}</b></td><td>${fmtDate(o.created_at)}</td>
        <td>${esc(o.customer_name)}<br><span class="muted small">${esc(o.customer_phone)}</span></td>
        <td class="hide-sm small">${o.items.map((i) => `${i.qty}× ${esc(i.name)}`).join("<br>")}</td>
        <td>${money(o.total, o.currency)}</td><td><span class="pill" data-s="${esc(o.status)}">${esc(ORDER_STATUS[o.status] || o.status)}</span></td></tr>`).join("")}
      </tbody></table>` : `<div class="empty">${S.orders.length ? "No hay pedidos con este filtro." : "Todavía no llegaron pedidos."}</div>`}`;
  const qi = $("#o-q");
  qi.oninput = () => { S.orderFilter.q = qi.value; const pos = qi.selectionStart; drawOrders(); const n = $("#o-q"); n.focus(); n.setSelectionRange(pos, pos); };
  $("#o-status").onchange = (e) => { S.orderFilter.status = e.target.value; drawOrders(); };
}

function openOrder(id) {
  const o = S.orders.find((x) => x.id === id);
  if (!o) return;
  const d = $("#editor");
  d.dataset.kind = "order"; d.dataset.id = id;
  const waText = `Hola ${o.customer_name.split(" ")[0]}! Te escribo de ${backendSite().brand.name} por tu pedido ${o.order_number}.`;
  const n = o.notified || {};
  d.innerHTML = `<div class="sheet__head"><h2 id="ed-title">Pedido ${esc(o.order_number)}</h2><button class="btn" data-close>Cerrar</button></div>
    <div class="sheet__body odetail">
      <div class="card"><dl class="kv">
        <dt>Fecha</dt><dd>${fmtDate(o.created_at)}</dd>
        <dt>Cliente</dt><dd><b>${esc(o.customer_name)}</b></dd>
        <dt>WhatsApp / tel.</dt><dd>${esc(o.customer_phone)} · <a href="${esc(waLink(o.customer_phone, waText))}" target="_blank" rel="noopener">Escribir por WhatsApp</a></dd>
        <dt>Email</dt><dd>${o.customer_email ? `<a href="mailto:${esc(o.customer_email)}?subject=${encodeURIComponent("Tu pedido " + o.order_number)}">${esc(o.customer_email)}</a>` : "—"}</dd>
        <dt>Comentarios</dt><dd>${esc(o.comments || "—")}</dd>
        <dt>Avisos enviados</dt><dd class="small">WhatsApp: ${esc(n.whatsapp || "—")} · Email: ${esc(n.email || "—")}</dd></dl></div>
      <div class="card"><h3>Piezas solicitadas</h3><table class="items"><thead><tr><th>Pieza</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr></thead><tbody>
        ${o.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${money(i.unitPrice, o.currency)}</td><td>${money(i.subtotal, o.currency)}</td></tr>`).join("")}
        </tbody><tfoot><tr><th colspan="3">Importe estimado</th><th>${money(o.total, o.currency)}</th></tr></tfoot></table>
        <p class="small muted">Precios al momento del pedido. Si confirmás la venta, acordate de actualizar el stock en «Productos».</p></div>
      <div class="card"><label class="fld"><span>Estado</span><select id="o-st">${Object.entries(ORDER_STATUS).map(([k, v]) => `<option value="${k}" ${k === o.status ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <label class="fld" style="margin-top:.8rem"><span>Notas internas (no las ve el cliente)</span><textarea id="o-notes" rows="4" maxlength="4000">${esc(o.internal_notes || "")}</textarea></label>
        <div style="display:flex;gap:.5rem;margin-top:.8rem;flex-wrap:wrap"><button class="btn btn--primary" id="o-save">Guardar</button>
        <button class="btn btn--danger" id="o-del" style="margin-left:auto">Eliminar pedido</button></div>
        <ul class="timeline" style="margin-top:1rem">${(o.status_history || []).map((h) => `<li>${fmtDate(h.at)} · ${esc(ORDER_STATUS[h.status] || h.status)}</li>`).join("")}</ul></div>
    </div>`;
  if (!d.open) d.showModal();
  history.replaceState(null, "", `#pedido=${encodeURIComponent(o.order_number)}`);
  $("#o-save").onclick = async () => {
    try {
      // updated_at filter = optimistic lock: fails if someone changed this order meanwhile
      const res = await S.supa.rest(`orders?id=eq.${o.id}&updated_at=eq.${encodeURIComponent(o.updated_at)}`, {
        method: "PATCH", body: { status: $("#o-st").value, internal_notes: $("#o-notes").value }, prefer: "return=representation",
      });
      if (!res.length) { toast("Este pedido se modificó desde otro lugar. Se recargó la información.", true); await loadOrders(); drawOrders(); return openOrder(o.id); }
      Object.assign(o, res[0]);
      toast("✔ Pedido actualizado");
      drawOrders(); openOrder(o.id);
      await loadOrders();
    } catch (e) { toast(e.message, true); }
  };
  $("#o-del").onclick = async () => {
    if (!(await ask("Eliminar pedido", `Se borrará definitivamente el pedido ${o.order_number} y los datos del cliente. Descargá una copia antes si la necesitás.`,
      [{ label: "Cancelar", value: null }, { label: "Eliminar", value: true, cls: "btn--danger" }]))) return;
    try { await S.supa.rest(`orders?id=eq.${o.id}`, { method: "DELETE" }); d.close(); await loadOrders(); drawOrders(); toast("Pedido eliminado"); }
    catch (e) { toast(e.message, true); }
  };
}

function renderWaitlist() {
  const box = $("#waitlist");
  guard(box, async () => {
    if (!box.dataset.loaded) box.innerHTML = `<p class="muted">Cargando…</p>`;
    await loadWaitlist();
    box.dataset.loaded = "1";
    drawWaitlist();
  });
}

function drawWaitlist() {
  const box = $("#waitlist");
  const { product, status } = S.waitFilter;
  const list = S.waitlist.filter((w) => (!product || w.product_id === product) && (!status || w.status === status));
  const groups = new Map();
  for (const w of list) { if (!groups.has(w.product_id)) groups.set(w.product_id, []); groups.get(w.product_id).push(w); }
  const products = [...new Map(S.waitlist.map((w) => [w.product_id, w.product_name])).entries()];
  const catalog = S.products;
  box.innerHTML = `<div class="toolbar" style="margin-bottom:1rem">
      <select id="w-prod"><option value="">Todas las piezas</option>${products.map(([id, name]) => `<option value="${esc(id)}" ${id === product ? "selected" : ""}>${esc(name)}</option>`).join("")}</select>
      <select id="w-st"><option value="">Todos los estados</option>${Object.entries(WAIT_STATUS).map(([k, v]) => `<option value="${k}" ${k === status ? "selected" : ""}>${v}</option>`).join("")}</select>
      <button class="btn" data-refresh>↻ Actualizar</button><button class="btn" data-export="waitlist">⬇ Copia (CSV)</button></div>
    <p class="hint">Personas que pidieron que les avises cuando vuelva una pieza agotada. ${sessionBar()}</p>
    ${groups.size ? [...groups.entries()].map(([pid, rows]) => {
      const p = catalog.find((x) => x.id === pid);
      const back = p && effectiveStatus(p) === "available" && !p.archived;
      return `<div class="group-head"><h3>${esc(rows[0].product_name)}</h3><span class="tag">${rows.length} interesado(s)</span>
        ${back ? `<span class="pill" data-s="confirmado">¡Volvió a estar disponible!</span>` : ""}</div>
        <table class="olist"><thead><tr><th>Fecha</th><th>Persona</th><th>Contacto</th><th class="hide-sm">Comentario</th><th>Estado</th></tr></thead><tbody>
        ${rows.map((w) => `<tr data-wid="${esc(w.id)}"><td>${fmtDate(w.created_at)}</td><td>${esc(w.customer_name)}</td>
          <td class="small">${w.customer_phone ? `<a href="${esc(waLink(w.customer_phone, `Hola ${w.customer_name.split(" ")[0]}! Te escribo de ${backendSite().brand.name} por la pieza «${w.product_name}» que nos pediste.`))}" target="_blank" rel="noopener">${esc(w.customer_phone)}</a><br>` : ""}
            ${w.customer_email ? `<a href="mailto:${esc(w.customer_email)}">${esc(w.customer_email)}</a>` : ""}</td>
          <td class="hide-sm small">${esc(w.comments || "")}</td>
          <td><select data-wst aria-label="Estado">${Object.entries(WAIT_STATUS).map(([k, v]) => `<option value="${k}" ${k === w.status ? "selected" : ""}>${v}</option>`).join("")}</select>
            <button class="icon" data-wdel title="Eliminar">🗑</button></td></tr>`).join("")}</tbody></table>`;
    }).join("") : `<div class="empty">${S.waitlist.length ? "No hay solicitudes con este filtro." : "Todavía no hay solicitudes de piezas agotadas."}</div>`}`;
  $("#w-prod").onchange = (e) => { S.waitFilter.product = e.target.value; drawWaitlist(); };
  $("#w-st").onchange = (e) => { S.waitFilter.status = e.target.value; drawWaitlist(); };
}

function bindBackendPanels() {
  $("#orders").addEventListener("click", (e) => {
    const row = e.target.closest("tr[data-oid]");
    if (row) openOrder(row.dataset.oid);
  });
  $("#waitlist").addEventListener("change", async (e) => {
    if (!e.target.matches("[data-wst]")) return;
    const id = e.target.closest("tr").dataset.wid;
    try {
      await S.supa.rest(`waitlist?id=eq.${id}`, { method: "PATCH", body: { status: e.target.value }, prefer: "return=minimal" });
      S.waitlist.find((w) => w.id === id).status = e.target.value;
      toast("✔ Estado actualizado");
      loadWaitlist();
    } catch (err) { toast(err.message, true); }
  });
  for (const sel of ["#orders", "#waitlist"]) {
    $(sel).addEventListener("click", async (e) => {
      if (e.target.closest("[data-logout]")) { e.preventDefault(); await S.supa.signOut(); showTab(S.tab); }
      if (e.target.closest("[data-refresh]")) showTab(S.tab);
      const ex = e.target.closest("[data-export]");
      if (ex) exportCsv(ex.dataset.export);
      if (e.target.closest("[data-wdel]")) {
        const id = e.target.closest("tr").dataset.wid;
        if (!(await ask("Eliminar solicitud", "Se borrarán los datos de esta persona.", [{ label: "Cancelar", value: null }, { label: "Eliminar", value: true, cls: "btn--danger" }]))) return;
        try { await S.supa.rest(`waitlist?id=eq.${id}`, { method: "DELETE" }); await loadWaitlist(); drawWaitlist(); } catch (err) { toast(err.message, true); }
      }
    });
  }
}

// CSV with ";" (Excel in Spanish). Cells starting with = + - @ are neutralized (formula injection).
function exportCsv(kind) {
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const rows = kind === "orders"
    ? [["Orden", "Fecha", "Estado", "Cliente", "Teléfono", "Email", "Piezas", "Importe", "Moneda", "Comentarios", "Notas internas"],
      ...S.orders.map((o) => [o.order_number, fmtDate(o.created_at), ORDER_STATUS[o.status] || o.status, o.customer_name, o.customer_phone, o.customer_email,
        o.items.map((i) => `${i.qty} x ${i.name} (${i.unitPrice})`).join(" | "), o.total, o.currency, o.comments, o.internal_notes])]
    : [["Fecha", "Pieza", "Estado", "Persona", "Teléfono", "Email", "Comentarios", "Notas internas"],
      ...S.waitlist.map((w) => [fmtDate(w.created_at), w.product_name, WAIT_STATUS[w.status] || w.status, w.customer_name, w.customer_phone, w.customer_email, w.comments, w.internal_notes])];
  const blob = new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `fragmento-${kind === "orders" ? "pedidos" : "lista-espera"}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast("Copia descargada. Guardala en un lugar privado: contiene datos personales.");
}

// ------------------------------------------------------------------ boot
async function loadLocal() {
  const d = await api("/api/data");
  S.site = d.site; S.products = d.products; S.revision = d.revision;
  S.saved = snapshot(); S.publishedSite = structuredClone(d.site); S.undo = [];
  afterChange();
}

async function init() {
  try {
    const r = await fetch("/api/status", { cache: "no-store" });
    if (r.ok) { S.status = await r.json(); S.local = !!S.status.local; }
  } catch { /* online mode */ }

  if (S.local) {
    await loadLocal();
    const draft = JSON.parse(localStorage.getItem("fragmento-admin-draft") || "null");
    if (draft && JSON.stringify({ site: draft.site, products: draft.products }) !== S.saved) {
      const same = draft.baseRevision === S.revision;
      const ok = await ask("Cambios sin publicar", same
        ? "La última vez quedaron cambios sin publicar. ¿Querés recuperarlos?"
        : "Hay cambios sin publicar de la última vez, pero la tienda se modificó después. Si los recuperás y publicás, reemplazarán esa versión.",
        [{ label: "Descartarlos", value: false }, { label: "Recuperarlos", value: true, cls: "btn--primary" }]);
      if (ok) { S.undo.push(S.saved); S.site = draft.site; S.products = draft.products; afterChange(); }
      else localStorage.removeItem("fragmento-admin-draft");
    }
    $("#mode").innerHTML = `<b>●</b> Conectado desde tu computadora`;
  } else {
    const d = await loadData("../");
    S.site = d.site; S.products = d.products; S.publishedSite = d.site;
    $("#mode").textContent = "Modo online · pedidos y lista de espera";
    renderLocalOnly();
  }
  $("#brand-name").textContent = S.site.brand.name;

  $$(".tabs [data-tab]").forEach((b) => b.addEventListener("click", () => {
    if (S.tab === "pedidos" && location.hash.startsWith("#pedido")) history.replaceState(null, "", "#");
    showTab(b.dataset.tab);
  }));
  if (S.local) { bindProducts(); bindSettings(); bindHistory(); }
  bindBackendPanels();

  const ed = $("#editor");
  ed.addEventListener("click", (e) => { if (e.target === ed || e.target.closest("[data-close]")) ed.close(); });
  ed.addEventListener("close", () => {
    if (ed.dataset.kind === "order") history.replaceState(null, "", "#");
    if (ed.dataset.kind === "product") renderProducts();
  });
  $("#undo").addEventListener("click", undo);
  $("#save").addEventListener("click", () => save());
  $("#preview").addEventListener("click", () => {
    localStorage.setItem("fragmento-preview", JSON.stringify({ site: S.site, products: S.products }));
    window.open("/?preview=1", "_blank");
  });
  addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.target.matches("input, textarea") && S.local) { e.preventDefault(); undo(); }
    if ((e.ctrlKey || e.metaKey) && e.key === "s" && S.local) { e.preventDefault(); if (isDirty()) save(); }
  });
  addEventListener("beforeunload", (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = ""; } });

  const h = location.hash;
  showTab(h.startsWith("#pedido") ? "pedidos" : h === "#espera" ? "espera" : S.local ? "productos" : "pedidos");

  // Refresh order counters periodically when logged in
  setInterval(() => {
    if (!S.supa?.user || document.hidden) return;
    loadOrders().then(() => { if (S.tab === "pedidos" && !$("#editor").open) drawOrders(); }).catch(() => {});
    loadWaitlist().catch(() => {});
  }, 60_000);
  if (supaReady() && S.supa.user) { loadOrders().catch(() => {}); loadWaitlist().catch(() => {}); }
}

init().catch((e) => { document.querySelector(".page").innerHTML = `<div class="notice">No se pudo abrir el panel: ${esc(e.message)}</div>`; });
