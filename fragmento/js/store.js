import { esc, formatPrice, paragraphs, instagramHandle, waLink, safeUrl, embedUrl } from "./lib/util.js";
import { isPurchasable, effectiveStatus, maxQty, publicProducts, images, cover, categoryName } from "./lib/catalog.js";
import { createCart, cartTotal } from "./lib/cart.js";
import { validateContact, LIMITS } from "./lib/validate.js";
import { loadData, applyTheme } from "./lib/data.js";
import { backendReady, sendRequest, orderText } from "./lib/api.js";

const $ = (s, el = document) => el.querySelector(s);
const state = { site: null, products: [], visible: [], filter: "all", onlyAvailable: false, step: "cart", contact: {}, startedAt: Date.now(), lastOrder: null };
const cart = createCart();

// ---------- helpers ----------
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 3200);
}

function price(n) { return formatPrice(n, state.site.orders); }

// Placeholder illustration (brand vessels) for pieces without photos.
function vessels(seed = 0) {
  const tones = ["var(--primary)", "var(--ink)", "var(--highlight)", "var(--accent)"];
  const a = tones[seed % 4], b = tones[(seed + 1) % 4];
  return `<svg class="vessels" viewBox="0 0 200 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="200" height="250" fill="var(--surface)"/><ellipse cx="100" cy="212" rx="80" ry="10" fill="var(--ink)" opacity=".07"/>
    <path fill="${a}" d="M62 92c0-7 5-10 5-15h20c0 5 5 8 5 15 10 9 15 23 15 42 0 28-10 78-30 78S47 162 47 134c0-19 5-33 15-42z"/>
    <path fill="${b}" opacity=".9" d="M118 128c0-5 3-8 3-11h15c0 3 3 6 3 11 8 7 12 17 12 30 0 22-8 54-22 54s-23-32-23-54c0-13 4-23 12-30z"/>
    <path fill="var(--accent)" d="M150 52l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/></svg>`;
}

function mediaThumb(p, i = 0) {
  const c = cover(p);
  return c ? `<img src="${esc(safeUrl(c.src))}" alt="${esc(c.alt || p.name)}" loading="lazy" />` : vessels(i);
}

// ---------- page sections ----------
function renderBrand() {
  const { brand, contact } = state.site;
  document.title = `${brand.name} · Cerámica artesanal`;
  $("#brand").innerHTML = `${brand.logo ? `<img src="${esc(safeUrl(brand.logo))}" alt="" />` : ""}${brand.showNameNextToLogo || !brand.logo ? `<span>${esc(brand.name)}</span>` : ""}`;
  $("#brand").setAttribute("aria-label", `${brand.name} · inicio`);
  const words = esc(brand.tagline).split(" ");
  const last = words.pop();
  $("#hero-title").innerHTML = words.length ? `${words.join(" ")} <em>${last}</em>` : last;
  $("#hero-subtitle").textContent = brand.subtitle;
  $("#hero-eyebrow").textContent = `Cerámica artesanal${contact.city ? " · " + contact.city.split(",")[0] : ""}`;
  $("#about-text").innerHTML = paragraphs(brand.about);
  const ig = safeUrl(contact.instagram);
  for (const id of ["#ig-top", "#ig-hero"]) { $(id).href = ig; $(id).hidden = !ig; }

  const pool = publicProducts(state.products);
  const heroSrc = safeUrl(brand.heroImage) || safeUrl(cover(pool.find((p) => p.featured && cover(p)) || pool.find(cover))?.src);
  $("#hero-art").innerHTML = heroSrc ? `<img src="${esc(heroSrc)}" alt="" />` : vessels(0);

  const words2 = ["Hecho a mano", "Piezas únicas", "Venta por stock", "No hay dos iguales", "Cerámica de autor"];
  $("#ribbon").innerHTML = [...words2, ...words2, ...words2, ...words2].map((w) => `<span>${w}</span>`).join("");

  $("#foot-brand").textContent = `© ${new Date().getFullYear()} ${brand.name}`;
  $("#foot-note").textContent = `Cerámica hecha a mano${contact.city ? " en " + contact.city : ""}`;
}

function renderContact() {
  const c = state.site.contact;
  $("#contact-delivery").textContent = c.deliveryInfo || "";
  const cards = [];
  const ig = safeUrl(c.instagram);
  if (ig) cards.push(`<a class="contact-card" href="${esc(ig)}" target="_blank" rel="noopener">
      <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1" class="fill"/></svg>
      <div><b>Instagram ${esc(instagramHandle(ig))}</b><span>Novedades del taller y mensajes directos</span></div></a>`);
  const wa = waLink(c.whatsapp, `Hola ${state.site.brand.name}! `);
  if (wa) cards.push(`<a class="contact-card" href="${esc(wa)}" target="_blank" rel="noopener">
      <svg viewBox="0 0 24 24"><path d="M4 20l1.3-4A8 8 0 1 1 8 19l-4 1z"/></svg><div><b>WhatsApp</b><span>${esc(c.whatsapp)}</span></div></a>`);
  if (/^[^\s@]+@[^\s@]+$/.test(c.email || "")) cards.push(`<a class="contact-card" href="mailto:${esc(c.email)}">
      <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg><div><b>Email</b><span>${esc(c.email)}</span></div></a>`);
  if (c.city) cards.push(`<div class="contact-card"><svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>
      <div><b>${esc(c.city)}</b><span>Taller de cerámica</span></div></div>`);
  $("#contact-cards").innerHTML = cards.join("");
}

function renderFilters() {
  const used = new Set(state.visible.map((p) => p.category));
  const cats = (state.site.categories || []).filter((c) => used.has(c.id));
  const chips = [{ id: "all", name: "Todas" }, ...cats];
  if (!chips.some((c) => c.id === state.filter)) state.filter = "all";
  $("#filters").innerHTML = cats.length > 1 ? chips.map((c) =>
    `<button class="chip" role="tab" data-cat="${esc(c.id)}" aria-selected="${c.id === state.filter}">${esc(c.name)}</button>`).join("") : "";
}

function renderGrid() {
  const list = state.visible.filter((p) => (state.filter === "all" || p.category === state.filter) && (!state.onlyAvailable || isPurchasable(p)));
  if (!list.length) {
    const ig = safeUrl(state.site.contact.instagram);
    $("#grid").innerHTML = `<div class="empty">${state.visible.length ? "No hay piezas con este filtro." :
      `Estamos preparando nuevas piezas.${ig ? ` Mientras tanto, mirá el taller en <a href="${esc(ig)}" target="_blank" rel="noopener">Instagram</a>.` : ""}`}</div>`;
    return;
  }
  $("#grid").innerHTML = list.map((p, i) => {
    const imgs = images(p);
    const out = effectiveStatus(p) === "sold_out";
    const badge = out ? `<span class="badge badge--soldout">Agotado</span>` : p.stock === 1 ? `<span class="badge badge--last">Última pieza</span>` : "";
    return `<button class="card${out ? " is-soldout" : ""}" data-id="${esc(p.id)}" aria-label="${esc(p.name)}${out ? " (agotado)" : ""}">
      <div class="card__media">${badge}${mediaThumb(p, i)}${imgs[1] ? `<img class="alt" src="${esc(safeUrl(imgs[1].src))}" alt="" loading="lazy" />` : ""}</div>
      <div class="card__body"><span class="card__name">${esc(p.name)}</span><span class="card__price">${price(p.price)}</span>
      <span class="card__cat">${esc(categoryName(state.site, p.category))}</span></div></button>`;
  }).join("");
}

// ---------- product detail ----------
function galleryItem(m, p) {
  if (m.type === "image") return `<img src="${esc(safeUrl(m.src))}" alt="${esc(m.alt || p.name)}" />`;
  if (m.type === "video") return `<video src="${esc(safeUrl(m.src))}" controls playsinline preload="metadata"></video>`;
  const e = embedUrl(m.url);
  if (e) return `<iframe src="${esc(e)}" title="Video de ${esc(p.name)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
  return "";
}

function openProduct(id, push = true) {
  const p = state.visible.find((x) => x.id === id);
  if (!p) return;
  const media = (p.media || []).filter((m) => galleryItem(m, p));
  const out = effectiveStatus(p) === "sold_out";
  const max = maxQty(p, state.site.orders);
  const thumbs = media.length > 1 ? `<div class="thumbs">${media.map((m, i) => `<button class="thumb${m.type !== "image" ? " thumb--video" : ""}" data-i="${i}" aria-label="Ver ${m.type === "image" ? "foto" : "video"} ${i + 1}" aria-current="${i === 0}">
      ${m.type === "image" ? `<img src="${esc(safeUrl(m.src))}" alt="" loading="lazy" />` : mediaThumb(p)}</button>`).join("")}</div>` : "";
  const features = (p.features || []).filter(Boolean);
  $("#product-body").innerHTML = `
    <div class="gallery"><div class="gallery__main" id="g-main">${media.length ? galleryItem(media[0], p) : vessels(1)}</div>${thumbs}</div>
    <div class="product__info">
      <p class="eyebrow" style="margin:0">${esc(categoryName(state.site, p.category))}</p>
      <h2 id="pm-title">${esc(p.name)}</h2>
      <div class="product__price">${price(p.price)}</div>
      <span class="avail${out ? " avail--out" : ""}">${out ? "Agotado por ahora" : p.stock != null && p.stock <= 3 ? `Disponible · ${p.stock === 1 ? "última pieza" : `quedan ${p.stock}`}` : "Disponible"}</span>
      <div class="product__desc">${paragraphs(p.description)}</div>
      ${features.length ? `<ul class="features">${features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
      ${out ? soldOutBlock(p) : `
        <div class="buy">
          <div class="qty" data-max="${max}"><button data-q="-1" aria-label="Menos">−</button><input id="pm-qty" type="number" min="1" max="${max}" value="1" aria-label="Cantidad" /><button data-q="1" aria-label="Más">+</button></div>
          <button class="btn" id="pm-add" data-id="${esc(p.id)}">Agregar al pedido</button>
        </div>`}
    </div>`;
  const modal = $("#product-modal");
  modal.dataset.id = p.id;
  modal.querySelectorAll(".thumb").forEach((b) => b.addEventListener("click", () => {
    $("#g-main").innerHTML = galleryItem(media[+b.dataset.i], p);
    modal.querySelectorAll(".thumb").forEach((t) => t.setAttribute("aria-current", t === b));
  }));
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  if (push) history.replaceState(null, "", `#pieza/${encodeURIComponent(p.id)}`);
}

function soldOutBlock(p) {
  return `<div class="soldout-box" id="waitlist">
    <span class="stamp">AGOTADO</span>
    <p style="margin:0">Esta pieza se agotó. Si te interesa, dejanos tus datos y te avisamos si vuelve a haber o si sale una parecida.
    <span class="muted">No es una reserva ni una compra.</span></p>
    <button class="btn btn--ghost" id="wl-open">Avisarme / Solicitar esta pieza</button>
  </div>`;
}

function waitlistForm(p) {
  const box = $("#waitlist");
  if (!backendReady(state.site)) {
    box.innerHTML = `<p style="margin:0">Escribinos y te avisamos cuando vuelva <b>${esc(p.name)}</b>.</p>${manualSendButtons(`Hola! Me interesa "${p.name}", que figura agotado. ¿Me avisan si vuelve a haber?`)}`;
    bindManualButtons(box, `Hola! Me interesa "${p.name}", que figura agotado. ¿Me avisan si vuelve a haber?`);
    return;
  }
  box.innerHTML = `<form class="form" id="wl-form" novalidate>
      <b>Avisame cuando vuelva: ${esc(p.name)}</b>
      ${field("name", "Nombre y apellido", "text", "name")}
      ${field("phone", "WhatsApp o teléfono", "tel", "tel")}
      ${field("email", "Correo electrónico", "email", "email", "Opcional si dejaste un teléfono")}
      ${field("comments", "Comentario (opcional)", "textarea")}
      <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
      <div class="ts" id="wl-ts"></div>
      <p class="note">${esc(state.site.orders.privacyNote || "")}</p>
      <button class="btn" type="submit">Enviar solicitud</button>
    </form>`;
  renderTurnstile("#wl-ts");
  $("#wl-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const data = Object.fromEntries(new FormData(f));
    const check = validateContact(data, { requirePhone: false });
    showErrors(f, check.errors);
    if (!check.ok) return;
    const btn = f.querySelector("[type=submit]");
    btn.disabled = true; btn.textContent = "Enviando…";
    try {
      await sendRequest(state.site, { type: "waitlist", productId: p.id, customer: check.value, website: data.website, startedAt: state.startedAt, turnstileToken: takeTurnstileToken() });
      box.innerHTML = `<span class="stamp">AGOTADO</span><p style="margin:0"><b>¡Listo, ${esc(check.value.name.split(" ")[0])}!</b> Guardamos tu solicitud.
        Te vamos a contactar si vuelve a haber esta pieza. Recordá que no es una reserva ni una compra.</p>`;
    } catch (err) {
      showErrors(f, err.fields || {});
      toast(err.message);
      btn.disabled = false; btn.textContent = "Enviar solicitud";
      resetTurnstile();
    }
  });
}

function field(name, label, type, autocomplete = "", hint = "") {
  const v = esc(state.contact[name] || "");
  const max = LIMITS[name] || 30;
  const input = type === "textarea"
    ? `<textarea name="${name}" rows="3" maxlength="${max}">${v}</textarea>`
    : `<input name="${name}" type="${type}" value="${v}" maxlength="${max}" ${autocomplete ? `autocomplete="${autocomplete}"` : ""} />`;
  return `<label class="field" data-field="${name}"><span>${label}</span>${input}${hint ? `<small>${hint}</small>` : ""}<span class="err"></span></label>`;
}

function showErrors(form, errors) {
  form.querySelectorAll(".field").forEach((f) => {
    const msg = errors[f.dataset.field] || "";
    f.classList.toggle("has-error", !!msg);
    f.querySelector(".err").textContent = msg;
  });
  const first = form.querySelector(".has-error input, .has-error textarea");
  if (first) first.focus();
}

// ---------- anti-spam (Cloudflare Turnstile, optional) ----------
let tsToken = "";
let tsWidget = null;
function renderTurnstile(sel) {
  const key = state.site.backend.turnstileSiteKey;
  if (!key) return;
  const mount = () => {
    if (!document.querySelector(sel)) return;
    tsWidget = window.turnstile.render(sel, { sitekey: key, callback: (t) => { tsToken = t; }, "expired-callback": () => { tsToken = ""; } });
  };
  if (window.turnstile) return mount();
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  s.async = true;
  s.onload = mount;
  document.head.appendChild(s);
}
function takeTurnstileToken() { const t = tsToken; tsToken = ""; return t; }
function resetTurnstile() { if (window.turnstile && tsWidget != null) window.turnstile.reset(tsWidget); }

// ---------- cart & checkout ----------
function updateCount() {
  const n = cart.count();
  const el = $("#cart-count");
  el.textContent = n;
  el.hidden = !n;
}

function setStep(step) {
  state.step = step;
  const order = ["cart", "data", "review", "done"];
  document.querySelectorAll("#steps li").forEach((li) => {
    const i = order.indexOf(li.dataset.step), cur = order.indexOf(step);
    li.classList.toggle("is-current", i === cur);
    li.classList.toggle("is-done", i < cur);
  });
  renderCart();
  $("#cart-body").scrollTop = 0;
}

function lineHtml(l, editable) {
  const max = maxQty(l.product, state.site.orders);
  return `<div class="line" data-id="${esc(l.product.id)}">
    <div class="line__img">${mediaThumb(l.product)}</div>
    <div><div class="line__name">${esc(l.product.name)}</div>
      <div class="line__meta">${editable ? `<div class="qty qty--sm"><button data-lq="-1" aria-label="Menos">−</button><input type="number" value="${l.qty}" min="1" max="${max}" aria-label="Cantidad" data-lqi /><button data-lq="1" aria-label="Más">+</button></div>
        <button class="link-btn" data-remove>Quitar</button>` : `${l.qty} × ${price(l.product.price)}`}</div></div>
    <div class="line__total">${price(l.product.price * l.qty)}</div></div>`;
}

function renderCart() {
  const body = $("#cart-body");
  const lines = cart.lines(state.products);
  const total = price(cartTotal(lines));
  const step = state.step;
  $("#steps").hidden = step === "cart" && !lines.length;

  if (step === "done" && state.lastOrder) {
    const o = state.lastOrder;
    body.innerHTML = `<div class="done">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m7.5 12.5 3 3 6-6.5"/></svg>
        <h3 style="margin:0">Solicitud recibida</h3>
        <span class="muted">Número de orden</span><div class="done__num">${esc(o.orderNumber)}</div>
        <span class="muted" style="font-size:.85rem">${esc(new Date(o.createdAt).toLocaleString(state.site.orders.locale || "es-AR"))}</span>
      </div>
      <div>${o.items.map((it) => `<div class="line" style="grid-template-columns:1fr auto"><div><div class="line__name">${esc(it.name)}</div>
        <div class="line__meta">${it.qty} × ${price(it.unitPrice)}</div></div><div class="line__total">${price(it.subtotal)}</div></div>`).join("")}</div>
      <div class="total"><span>Importe estimado</span><b>${price(o.total)}</b></div>
      <p class="note note--warn">${esc(state.site.orders.confirmationMessage)}</p>
      <div class="drawer__foot"><button class="btn btn--block" data-close>Seguir mirando</button></div>`;
    return;
  }

  if (!lines.length) {
    state.step = "cart";
    body.innerHTML = `<div class="done" style="padding-top:2rem">${vesselsMini()}<p>Tu pedido está vacío.</p><a class="btn" href="#piezas" data-close>Ver piezas</a></div>`;
    return;
  }

  if (step === "cart") {
    body.innerHTML = `<div>${lines.map((l) => lineHtml(l, true)).join("")}</div>
      <div class="total"><span>Importe estimado</span><b>${total}</b></div>
      <p class="note">Es una solicitud de compra: no pagás nada ahora. Te contactamos para confirmar disponibilidad, envío y forma de pago.</p>
      <div class="drawer__foot"><button class="btn btn--block" data-go="data">Continuar</button></div>`;
    return;
  }

  if (step === "data") {
    body.innerHTML = `<form class="form" id="checkout-form" novalidate>
        ${field("name", "Nombre y apellido", "text", "name")}
        ${field("phone", "WhatsApp o teléfono", "tel", "tel", "Con código de área, por ejemplo 11 2345 6789")}
        ${field("email", "Correo electrónico (opcional)", "email", "email")}
        ${field("comments", "Comentarios (opcional)", "textarea", "", "Por ejemplo: zona de envío, si es para regalo…")}
        <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
        <div class="drawer__foot"><button class="btn btn--block" type="submit">Revisar pedido</button>
        <button class="link-btn" type="button" data-go="cart">← Volver a las piezas</button></div>
      </form>`;
    $("#checkout-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target));
      const check = validateContact(data, { requirePhone: true });
      state.contact = { ...check.value, website: data.website };
      sessionStorage.setItem("fragmento-contact", JSON.stringify(check.value));
      showErrors(e.target, check.errors);
      if (check.ok) setStep("review");
    });
    return;
  }

  // review
  const c = state.contact;
  const online = backendReady(state.site);
  body.innerHTML = `<div>${lines.map((l) => lineHtml(l, false)).join("")}</div>
    <div class="total"><span>Importe estimado</span><b>${total}</b></div>
    <dl class="summary"><dt>Nombre</dt><dd>${esc(c.name)}</dd><dt>WhatsApp / teléfono</dt><dd>${esc(c.phone)}</dd>
      ${c.email ? `<dt>Email</dt><dd>${esc(c.email)}</dd>` : ""}${c.comments ? `<dt>Comentarios</dt><dd>${esc(c.comments)}</dd>` : ""}</dl>
    <p class="note">${esc(state.site.orders.privacyNote || "")}</p>
    ${online ? `<div class="ts" id="co-ts"></div>
      <div class="drawer__foot"><button class="btn btn--block btn--accent" id="confirm">Confirmar solicitud</button>
      <button class="link-btn" data-go="data">← Editar mis datos</button></div>`
    : `<p class="note note--warn">Los pedidos online todavía no están activados. Enviá este resumen por mensaje y te respondemos para confirmar.</p>
      ${manualSendButtons(orderText(state.site, lines, c))}<button class="link-btn" data-go="data">← Editar mis datos</button>`}`;
  if (online) {
    renderTurnstile("#co-ts");
    $("#confirm").addEventListener("click", submitOrder);
  } else {
    bindManualButtons(body, orderText(state.site, lines, c));
  }
}

function vesselsMini() { return `<div style="width:120px;height:150px;border-radius:999px 999px 14px 14px;overflow:hidden">${vessels(2)}</div>`; }

// Fallback while the backend is not configured: the customer sends the summary herself.
function manualSendButtons() {
  const c = state.site.contact;
  const ig = instagramHandle(c.instagram).slice(1);
  return `<div class="drawer__foot">
    ${ig ? `<button class="btn btn--block" data-manual="ig">Copiar y enviar por Instagram</button>` : ""}
    ${waLink(c.whatsapp) ? `<button class="btn btn--block btn--ghost" data-manual="wa">Enviar por WhatsApp</button>` : ""}</div>`;
}
function bindManualButtons(root, text) {
  root.querySelectorAll("[data-manual]").forEach((b) => b.addEventListener("click", async () => {
    if (b.dataset.manual === "wa") return window.open(waLink(state.site.contact.whatsapp, text), "_blank", "noopener");
    try { await navigator.clipboard.writeText(text); toast("Resumen copiado: pegalo en el mensaje de Instagram."); } catch { /* clipboard blocked */ }
    window.open(`https://ig.me/m/${instagramHandle(state.site.contact.instagram).slice(1)}`, "_blank", "noopener");
  }));
}

async function submitOrder() {
  const btn = $("#confirm");
  btn.disabled = true;
  btn.textContent = "Enviando…";
  const { website, ...customer } = state.contact;
  try {
    const res = await sendRequest(state.site, {
      type: "order",
      items: cart.items.map((i) => ({ id: i.id, qty: i.qty })),
      customer, website, startedAt: state.startedAt, turnstileToken: takeTurnstileToken(),
    });
    state.lastOrder = res.order;
    cart.clear();
    updateCount();
    setStep("done");
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "Confirmar solicitud";
    resetTurnstile();
    if (err.code === "unavailable" && Array.isArray(err.fields?.unavailable)) {
      // Somebody else got the last piece, or it was sold out meanwhile: refresh the catalog and go back.
      await refreshCatalog();
      setStep("cart");
    } else if (err.fields && Object.keys(err.fields).length) {
      setStep("data");
      showErrors($("#checkout-form"), err.fields);
    }
    toast(err.message);
  }
}

async function refreshCatalog() {
  try {
    const fresh = await loadData();
    state.products = fresh.products;
    state.visible = publicProducts(fresh.products);
  } catch { /* keep current data */ }
  cart.reconcile(state.products, state.site.orders);
  updateCount();
  renderGrid();
}

function openCart() {
  const d = $("#cart");
  if (state.step === "done") state.step = "cart";
  setStep(state.step);
  if (!d.open) d.showModal();
}

// ---------- events ----------
function bind() {
  $("#grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) openProduct(c.dataset.id); });
  $("#filters").addEventListener("click", (e) => {
    const c = e.target.closest(".chip"); if (!c) return;
    state.filter = c.dataset.cat; renderFilters(); renderGrid();
  });
  $("#only-available").addEventListener("change", (e) => { state.onlyAvailable = e.target.checked; renderGrid(); });
  $("#cart-open").addEventListener("click", openCart);

  for (const d of document.querySelectorAll("dialog")) {
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
    d.addEventListener("close", () => {
      if (d.id === "product-modal" && location.hash.startsWith("#pieza/")) history.replaceState(null, "", "#piezas");
      if (d.id === "cart" && state.step === "done") { state.step = "cart"; state.lastOrder = null; }
    });
  }

  const pm = $("#product-modal");
  pm.addEventListener("click", (e) => {
    const q = e.target.closest("[data-q]");
    if (q) {
      const input = $("#pm-qty");
      input.value = Math.max(1, Math.min(+input.max, (+input.value || 1) + +q.dataset.q));
    }
    if (e.target.closest("#pm-add")) {
      const p = state.visible.find((x) => x.id === pm.dataset.id);
      const before = cart.qtyOf(p.id);
      const after = cart.add(p, +$("#pm-qty").value || 1, state.site.orders);
      updateCount();
      $("#cart-open").classList.remove("bump"); void $("#cart-open").offsetWidth; $("#cart-open").classList.add("bump");
      toast(after === before ? "Ya tenés la cantidad máxima disponible de esta pieza." : `Agregado al pedido: ${p.name}`);
      if (after !== before) { pm.close(); openCart(); }
    }
    if (e.target.closest("#wl-open")) waitlistForm(state.visible.find((x) => x.id === pm.dataset.id));
  });

  const cb = $("#cart-body");
  cb.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]");
    if (go) { e.preventDefault(); return setStep(go.dataset.go); }
    const line = e.target.closest(".line");
    if (!line) return;
    const p = state.products.find((x) => x.id === line.dataset.id);
    if (e.target.closest("[data-remove]")) { cart.remove(p.id); updateCount(); renderCart(); }
    const q = e.target.closest("[data-lq]");
    if (q) { cart.setQty(p, cart.qtyOf(p.id) + +q.dataset.lq, state.site.orders); updateCount(); renderCart(); }
  });
  cb.addEventListener("change", (e) => {
    if (!e.target.matches("[data-lqi]")) return;
    const p = state.products.find((x) => x.id === e.target.closest(".line").dataset.id);
    cart.setQty(p, +e.target.value || 0, state.site.orders); updateCount(); renderCart();
  });

  window.addEventListener("hashchange", route);
  addEventListener("scroll", () => $("#top").classList.toggle("is-scrolled", scrollY > 10), { passive: true });
}

function route() {
  const m = location.hash.match(/^#pieza\/(.+)$/);
  if (m) openProduct(decodeURIComponent(m[1]), false);
}

async function init() {
  try {
    const data = await loadData();
    state.site = data.site;
    state.products = data.products;
    state.visible = publicProducts(data.products);
    $("#preview-bar").hidden = !data.preview;
  } catch (e) {
    document.querySelector("main").innerHTML = `<div class="wrap section"><p class="empty">No se pudo cargar la tienda. Recargá la página en unos segundos.</p></div>`;
    return;
  }
  try { state.contact = JSON.parse(sessionStorage.getItem("fragmento-contact") || "{}"); } catch { state.contact = {}; }
  applyTheme(state.site);
  renderBrand();
  renderContact();
  renderFilters();
  renderGrid();
  const { removed } = cart.reconcile(state.products, state.site.orders);
  if (removed.length) toast(`Quitamos de tu pedido piezas que ya no están disponibles: ${removed.join(", ")}`);
  updateCount();
  bind();
  route();
}

init();
