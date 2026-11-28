// Contact form delivery via FormSubmit (https://formsubmit.co) — free, no backend needed.
// The first message triggers an activation email to this address; after confirming it,
// FormSubmit gives you a random alias you can paste here to hide your real email.
const CONTACT_EMAIL = PORTFOLIO.contacto.email;
const FORM_ENDPOINT = `https://formsubmit.co/ajax/${CONTACT_EMAIL}`;

// ---------- i18n ----------
// Spanish texts live in index.html and are captured at load; only English is defined here.
const EN = {
  "nav.about": "About",
  "nav.experience": "Experience",
  "nav.projects": "Projects",
  "nav.skills": "Skills",
  "nav.contact": "Contact",
  "hero.hello": "Hi, I'm",
  "hero.cta": "Contact me",
  "hero.cv": "Download CV",
  "stats.years": "Years of experience",
  "stats.projects": "Projects",
  "stats.countries": "Countries",
  "about.title": "About me",
  "svc.title": "What I bring",
  "exp.title": "Experience",
  "proj.title": "Projects",
  "skills.title": "Skills &amp; Education",
  "contact.title": "Contact",
  "contact.heading": "Let's talk",
  "form.name": "Name",
  "form.subject": "Subject",
  "form.message": "Message",
  "form.send": "Send message",
};
const UI = {
  es: {
    themeToLight: "Cambiar a modo claro",
    themeToDark: "Cambiar a modo oscuro",
    langLabel: "Change language to English",
    langTitle: "English",
    menu: "Abrir menú",
    fill: "Por favor completa todos los campos.",
    email: "Introduce un email válido.",
    sending: "Enviando…",
    ok: "¡Mensaje enviado! Te responderé lo antes posible.",
    err: `No se pudo enviar. Escríbeme a ${CONTACT_EMAIL}`,
  },
  en: {
    themeToLight: "Switch to light mode",
    themeToDark: "Switch to dark mode",
    langLabel: "Cambiar idioma a español",
    langTitle: "Español",
    menu: "Open menu",
    fill: "Please fill in all fields.",
    email: "Please enter a valid email.",
    sending: "Sending…",
    ok: "Message sent! I'll get back to you as soon as possible.",
    err: `Couldn't send the message. Email me at ${CONTACT_EMAIL}`,
  },
};

const i18nEls = document.querySelectorAll("[data-i18n]");
const ES = {};
i18nEls.forEach((el) => { ES[el.dataset.i18n] ??= el.innerHTML.trim(); });

// ?lang=en|es in the URL wins over the saved preference (used by the old indexEN.html link)
const urlLang = new URLSearchParams(location.search).get("lang");
let lang = ["es", "en"].includes(urlLang) ? urlLang : localStorage.getItem("lang") === "en" ? "en" : "es";

// ---------- Content from js/data.js ----------
const LABELS = {
  es: { present: "Presente", featured: "Destacado", github: "Ver en GitHub →", link: "Ver proyecto →", edu: "Educación", langs: "Idiomas", loc: "Ubicación", and: "y" },
  en: { present: "Present", featured: "Featured", github: "View on GitHub →", link: "View project →", edu: "Education", langs: "Languages", loc: "Location", and: "and" },
};
// Text fields in data.js are either "plain text" or { es: "...", en: "..." }
const tr = (v) => (v == null ? "" : typeof v === "string" ? v : v[lang] ?? v.es ?? "");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const flag = (code) => (code ? `<img class="flag" src="https://flagcdn.com/w40/${esc(code.toLowerCase())}.png" alt="" width="20" height="15" /> ` : "");
let contentRendered = false;

// Local editor only (editar.bat): every text is tagged with its place in data.js so it can be edited in place
const editing = () => window.PORTFOLIO_EDIT === true;
const E = (path, html, ph = "") => (editing() ? `<span data-p="${path}" data-ph="${esc(ph)}">${html}</span>` : html);
const A = (attrs) => (editing() ? " " + attrs : "");

function renderContent() {
  const L = LABELS[lang];
  const ed = editing();
  const { perfil, experiencia, proyectos } = PORTFOLIO;
  // Content after the first render must not wait for the scroll animation again
  const rv = contentRendered ? "reveal visible" : "reveal";
  const chips = (list, path) => list.map((t, i) => `<span${A(`data-i="${path}.${i}" data-p="${path}.${i}"`)}>${tr(t)}</span>`).join("");
  const items = (list, path) => list.map((t, i) => `<li${A(`data-i="${path}.${i}"`)}>${E(`${path}.${i}`, tr(t))}</li>`).join("");

  document.getElementById("hero-eyebrow").innerHTML = ed
    ? [E("perfil.puesto", tr(perfil.puesto), "Puesto"), E("perfil.empresa", tr(perfil.empresa), "Empresa"), E("perfil.ciudad", tr(perfil.ciudad), "Ciudad")].join(" · ")
    : [perfil.puesto, perfil.empresa, perfil.ciudad].map(tr).filter(Boolean).join(" · ");
  document.getElementById("hero-title").innerHTML = E("perfil.titulo", tr(perfil.titulo), "Titular");
  document.getElementById("hero-lead").innerHTML = E("perfil.resumen", tr(perfil.resumen), "Resumen");

  document.getElementById("timeline").innerHTML = experiencia.map((e, i) => {
    const p = `experiencia.${i}`;
    const logo = e.logo
      ? `<img class="company-logo" src="${esc(e.logo)}" alt="${esc(tr(e.empresa))}" width="44" height="44"${A(`data-url="${p}.logo" data-kind="logo"`)} />`
      : `<span class="company-logo company-logo--text"${A(`data-url="${p}.logo" data-kind="logo"`)}>${esc(tr(e.empresa).charAt(0))}</span>`;
    return `
    <li class="timeline__item ${rv} ${e.destacado ? "highlight" : ""}"${A(`data-i="${p}"`)}>
      <div class="timeline__meta">${E(`${p}.desde`, tr(e.desde), "MM/AAAA")} — ${E(`${p}.hasta`, e.hasta ? tr(e.hasta) : L.present, L.present)}${e.lugar || ed ? ` · ${E(`${p}.lugar`, tr(e.lugar), "Lugar")}` : ""}</div>
      <div class="timeline__head">
        ${logo}
        <h3>${E(`${p}.cargo`, tr(e.cargo), "Puesto")} · <span class="${e.destacado ? "accent" : ""}">${E(`${p}.empresa`, tr(e.empresa), "Empresa")}</span></h3>
      </div>
      ${e.proyecto || ed ? `<p class="timeline__project">${E(`${p}.proyecto`, tr(e.proyecto), "Proyecto / cliente (opcional)")}</p>` : ""}
      <ul${A(`data-l="${p}.tareas"`)}>${items(e.tareas || [], `${p}.tareas`)}</ul>
    </li>`;
  }).join("");

  document.getElementById("projects").innerHTML = proyectos.map((pr, i) => {
    const p = `proyectos.${i}`;
    const emp = E(`${p}.empresa`, tr(pr.empresa), "Empresa (opcional)");
    const tag = pr.destacado
      ? `<span class="tag">${L.featured}${pr.empresa || ed ? ` · ${emp}` : ""}</span>`
      : pr.empresa || ed ? `<span class="tag tag--soft">${emp}</span>` : "";
    const link = pr.enlace
      ? `<a class="link" href="${esc(pr.enlace)}" target="_blank" rel="noopener"${A(`data-url="${p}.enlace" data-kind="link"`)}>${/github\.com/.test(pr.enlace) ? L.github : L.link}</a>`
      : ed ? `<a class="link ed-empty" href="#" data-url="${p}.enlace" data-kind="link">+ Enlace (opcional)</a>` : "";
    const fl = ed ? `<span class="ed-flag" data-url="${p}.bandera" data-kind="flag" title="Bandera">${flag(pr.bandera) || "🏳️ "}</span>` : flag(pr.bandera);
    return `
    <article class="project ${pr.destacado ? "project--featured" : ""} ${rv}"${A(`data-i="${p}"`)}>
      ${tag}
      <h3>${E(`${p}.nombre`, tr(pr.nombre), "Nombre del proyecto")}</h3>
      <p class="project__country">${fl}${E(`${p}.subtitulo`, tr(pr.subtitulo), "Subtítulo")}</p>
      ${pr.descripcion || ed ? `<p>${E(`${p}.descripcion`, tr(pr.descripcion), "Descripción (opcional)")}</p>` : ""}
      ${pr.tareas?.length || ed ? `<ul class="project__tasks"${A(`data-l="${p}.tareas"`)}>${items(pr.tareas || [], `${p}.tareas`)}</ul>` : ""}
      ${pr.etiquetas?.length || ed ? `<div class="chips"${A(`data-l="${p}.etiquetas"`)}>${chips(pr.etiquetas || [], `${p}.etiquetas`)}</div>` : ""}
      ${link}
    </article>`;
  }).join("");

  // Automatic figures: years since career start, number of projects, countries and client names
  const [m, y] = String(perfil.inicioCarrera || "01/2021").split("/").map(Number);
  const years = Math.floor((Date.now() - new Date(y, m - 1, 1)) / (365.25 * 24 * 3600 * 1000));
  const plain = (h) => { const d = document.createElement("div"); d.innerHTML = h; return d.textContent; };
  const clientList = [...new Set(proyectos.filter((p) => p.empresa).map((p) => plain(tr(p.nombre)).split(" · ")[0]))];
  const clients = clientList.length > 1 ? `${clientList.slice(0, -1).join(", ")} ${L.and} ${clientList.at(-1)}` : clientList.join("");
  const fill = (s) => tr(s).replace(/\{años\}/g, years).replace(/\{proyectos\}/g, proyectos.length).replace(/\{clientes\}/g, esc(clients));
  document.getElementById("years").textContent = `${years}+`;
  document.getElementById("about-p1").innerHTML = E("perfil.sobreMi", fill(perfil.sobreMi), "Párrafo 1");
  document.getElementById("about-p2").innerHTML = E("perfil.sobreMi2", fill(perfil.sobreMi2), "Párrafo 2");
  document.getElementById("hero-badges").innerHTML = ed
    ? chips(perfil.etiquetas || [], "perfil.etiquetas")
    : (perfil.etiquetas || []).map((t) => `<span>${tr(t)}</span>`).join("");

  const { servicios = [], habilidades = [], educacion = [], idiomas, contacto = {} } = PORTFOLIO;
  document.getElementById("services").innerHTML = servicios.map((s, i) => `
    <article class="card"${A(`data-i="servicios.${i}"`)}><div class="card__icon">${E(`servicios.${i}.icono`, esc(s.icono || ""), "🙂")}</div><h3>${E(`servicios.${i}.titulo`, tr(s.titulo), "Título")}</h3><p>${E(`servicios.${i}.texto`, tr(s.texto), "Texto")}</p></article>`).join("");
  document.getElementById("skills").innerHTML = habilidades.map((g, i) => `
    <div class="card"${A(`data-i="habilidades.${i}"`)}><h3>${E(`habilidades.${i}.titulo`, tr(g.titulo), "Grupo")}</h3><div class="chips"${A(`data-l="habilidades.${i}.etiquetas"`)}>${(g.etiquetas || []).map((t, j) => `<span${A(`data-i="habilidades.${i}.etiquetas.${j}" data-p="habilidades.${i}.etiquetas.${j}"`)}>${tr(t)}</span>`).join("")}</div></div>`).join("") + `
    <div class="card"><h3>${L.edu}</h3>
      <ul class="edu"${A('data-l="educacion"')}>${educacion.map((e, i) => `<li${A(`data-i="educacion.${i}"`)}><strong>${E(`educacion.${i}.titulo`, tr(e.titulo), "Título")}</strong><br />${E(`educacion.${i}.detalle`, tr(e.detalle), "Centro · años")}</li>`).join("")}</ul>
      ${idiomas || ed ? `<h3>${L.langs}</h3><p>${E("idiomas", tr(idiomas), "Idiomas")}</p>` : ""}</div>`;

  const c = contacto;
  document.getElementById("contact-intro").innerHTML = E("contacto.intro", tr(c.intro), "Texto de contacto");
  document.getElementById("contact-note").innerHTML = E("contacto.nota", tr(c.nota), "Nota final (opcional)");
  const row = (icon, label, body) => `<li><span class="contact__icon">${icon}</span><div><small>${label}</small>${body}</div></li>`;
  const ext = (url, text, path) => `<a href="${esc(url)}" target="_blank" rel="noopener"${A(`data-url="${path}" data-kind="link"`)}>${text}</a>`;
  document.getElementById("contact-list").innerHTML = [
    (c.ubicacion || ed) && row("📍", L.loc, E("contacto.ubicacion", tr(c.ubicacion), "Ciudad, País")),
    c.email && row("✉️", "Email", `<a href="mailto:${esc(c.email)}"${A('data-url="contacto.email" data-kind="email"')}>${esc(c.email)}</a>`),
    c.linkedin && row("💼", "LinkedIn", ext(c.linkedin, esc(c.linkedin.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")), "contacto.linkedin")),
    c.whatsapp && row("💬", "WhatsApp", ext(c.whatsapp, tr(c.whatsappTexto) || "WhatsApp", "contacto.whatsapp")),
  ].filter(Boolean).join("");

  // Tab title, description and footer follow the current job
  const role = [perfil.puesto, perfil.empresa].map((v) => plain(tr(v))).filter(Boolean).join(" · ");
  document.title = `Gabriel Vargas | ${role}`;
  document.querySelector('meta[name="description"]').content = `Gabriel Vargas · ${role} · ${plain(tr(perfil.titulo))}`;
  document.getElementById("footer-role").textContent = plain(tr(perfil.titulo));
  document.getElementById("stat-projects").textContent = proyectos.length;
  document.getElementById("stat-countries").textContent = new Set(proyectos.map((p) => p.bandera).filter(Boolean)).size;
  contentRendered = true;
}

function applyLang(next) {
  lang = next;
  renderContent();
  const dict = lang === "en" ? EN : ES;
  i18nEls.forEach((el) => {
    const v = dict[el.dataset.i18n];
    if (v !== undefined) el.innerHTML = v; // trusted, static strings only
  });
  document.documentElement.lang = lang;
  const btn = document.getElementById("lang-toggle");
  btn.setAttribute("aria-label", UI[lang].langLabel);
  btn.title = UI[lang].langTitle;
  btn.querySelectorAll(".lang-toggle__opt").forEach((o) => o.classList.toggle("active", o.dataset.lang === lang));
  document.querySelector(".nav__toggle").setAttribute("aria-label", UI[lang].menu);
  updateThemeLabel();
  localStorage.setItem("lang", lang);
}
document.getElementById("lang-toggle").addEventListener("click", () => applyLang(lang === "es" ? "en" : "es"));

// ---------- Theme ----------
const root = document.documentElement;
const themeBtn = document.getElementById("theme-toggle");
function updateThemeLabel() {
  const dark = root.dataset.theme === "dark";
  const label = dark ? UI[lang].themeToLight : UI[lang].themeToDark;
  themeBtn.setAttribute("aria-label", label);
  themeBtn.title = label;
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0b0f14" : "#f6f8fb";
}
themeBtn.addEventListener("click", () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("theme", root.dataset.theme);
  updateThemeLabel();
});

applyLang(lang);

// ---------- Misc ----------
document.getElementById("year").textContent = new Date().getFullYear();

const toggle = document.querySelector(".nav__toggle");
const links = document.querySelector(".nav__links");
toggle.addEventListener("click", () => {
  const open = links.classList.toggle("open");
  toggle.setAttribute("aria-expanded", open);
});
links.addEventListener("click", (e) => {
  if (e.target.tagName === "A") links.classList.remove("open");
});

const nav = document.querySelector(".nav");
addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 10), { passive: true });

const observer = new IntersectionObserver(
  (entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("visible"); observer.unobserve(en.target); }
  }),
  { threshold: 0.1 }
);
document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));

// ---------- Contact form ----------
const form = document.getElementById("contact-form");
const statusEl = form.querySelector(".form__status");
const submitBtn = form.querySelector("button[type=submit]");

function setStatus(msg, type) {
  statusEl.textContent = msg;
  statusEl.className = `form__status ${type || ""}`;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (data._honey) return; // bot
  const t = UI[lang];

  if (!data.name.trim() || !data.subject.trim() || !data.message.trim()) {
    return setStatus(t.fill, "err");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    return setStatus(t.email, "err");
  }

  submitBtn.disabled = true;
  setStatus(t.sending);
  try {
    const res = await fetch(FORM_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        name: data.name,
        email: data.email,
        message: data.message,
        _subject: `[Portfolio] ${data.subject}`,
        _replyto: data.email,
        _template: "table",
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === "false" || json.success === false) {
      throw new Error(json.message || `HTTP ${res.status}`);
    }
    form.reset();
    setStatus(t.ok, "ok");
  } catch (err) {
    console.error(err);
    setStatus(t.err, "err");
  } finally {
    submitBtn.disabled = false;
  }
});
