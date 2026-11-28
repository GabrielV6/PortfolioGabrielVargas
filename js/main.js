// Contact form delivery via FormSubmit (https://formsubmit.co) — free, no backend needed.
// The first message triggers an activation email to this address; after confirming it,
// FormSubmit gives you a random alias you can paste here to hide your real email.
const CONTACT_EMAIL = "ecgabrielec@hotmail.com";
const FORM_ENDPOINT = `https://formsubmit.co/ajax/${CONTACT_EMAIL}`;
const CAREER_START = new Date(2021, 2, 1);

// ---------- i18n ----------
// Spanish texts live in index.html and are captured at load; only English is defined here.
const EN = {
  "nav.about": "About",
  "nav.experience": "Experience",
  "nav.projects": "Projects",
  "nav.skills": "Skills",
  "nav.contact": "Contact",
  "hero.eyebrow": "Senior Consultant · Deloitte · Madrid",
  "hero.hello": "Hi, I'm",
  "hero.role": "SAP IS-U &amp; S/4HANA Utilities Consultant",
  "hero.lead": "I design and implement SAP solutions for the Utilities industry (power, water and gas). I'm currently working on the <strong>SAP S/4HANA Utilities</strong> implementation for <strong>Naturgy Industrial</strong> as a member of the Design Authority Board.",
  "hero.cta": "Contact me",
  "hero.cv": "Download CV",
  "stats.years": "Years of experience",
  "stats.projects": "Projects",
  "stats.countries": "Countries",
  "about.title": "About me",
  "about.p1": "I'm a <strong>Senior SAP IS-U Consultant</strong> with over five years of experience in implementation, AMS and enhancement projects for Utilities companies in Spain and LATAM (Naturgy, ENEL Argentina, ENEL Chile, ENEL Colombia and ESSBIO).",
  "about.p2": "I specialize in the <strong>CS, DM, EDM, Billing &amp; Invoicing (B&amp;I)</strong> and Security modules, combining a functional view with a technical background in <strong>.NET, Java, SQL and web services</strong>. I hold a University Technical Degree in Programming (UTN) and I'm completing a Bachelor's in Data Science.",
  "svc.1.t": "SAP IS-U Consulting",
  "svc.1.d": "Process analysis, solution design and impact assessment across CS, DM, EDM, B&amp;I and Security.",
  "svc.2.t": "S/4HANA Implementation",
  "svc.2.d": "Design Authority, Salesforce ↔ SAP E2E testing, Switching processes, defect management and go-live.",
  "svc.3.t": "Development &amp; Integration",
  "svc.3.d": ".NET / Java back-end, SQL Server, PostgreSQL, SOAP/REST integrations with SoapUI and Postman.",
  "exp.title": "Experience",
  "exp.1.date": "02/2026 — Present",
  "c.spain": "Spain",
  "exp.1.project": "Project: Naturgy Industrial — SAP S/4HANA Utilities implementation",
  "exp.1.b1": "Member of the <strong>Design Authority Board (DAB)</strong>: validating and defining functional and technical solutions.",
  "exp.1.sf": "<strong>End-to-end (E2E) view of the business process across Salesforce and SAP IS-U</strong>: Salesforce object model, object relationships and their integration with SAP throughout the commercial lifecycle.",
  "exp.1.sw": "<strong>Switching</strong> processes with distribution system operators (DSOs): activation requests, new connections and supplier changes, tracked end to end across Salesforce and SAP.",
  "exp.1.b2": "Business process and functional requirements analysis.",
  "exp.1.b3": "Impact assessment and solution definition within the SAP IS-U ecosystem.",
  "exp.1.b4": "Coordination with functional, technical and business teams.",
  "exp.1.b5": "End-to-end (E2E) testing, incident management and defect tracking.",
  "exp.1.b6": "Writing and reviewing functional and technical documentation; support in design, implementation and go-live.",
  "exp.2.b1": "Billing &amp; Invoicing (B&amp;I) functional consultant.",
  "exp.2.b2": "Techno-functional consultant for CS | DM | EDM in the power, water and gas industry.",
  "exp.2.b3": "Technical and functional documentation, incident resolution, enhancements and project management.",
  "exp.3.b1": "Managed the B&amp;I and Customer Service (CS) functional desks.",
  "exp.3.b2": "Backlog management with the client: prioritization, requirements definition and deliverable tracking.",
  "exp.3.b3": "Resource and SLA management, strategy definition and solution analysis.",
  "exp.4.b1": "SAP IS-U functional consultant specialized in CS, DM, EDM and Security, with S/4HANA and .NET experience.",
  "exp.4.b2": "System integration through Web Services and SQL; support for SAP and Salesforce.",
  "exp.4.b3": "Incident management, requirements analysis, debugging, ServiceNow and Jira (ITSM).",
  "exp.5.b1": "SAP IS-U Consultant — CS | DM | EDM | Security.",
  "exp.5.b2": "User support and training, incident and requirements gathering, functional documentation.",
  "exp.5.b3": "QA tester for features developed in SAP.",
  "proj.title": "Projects",
  "proj.featured": "Featured · Deloitte",
  "proj.1.d": "SAP S/4HANA implementation for Naturgy's industrial business. I take part in the Design Authority Board, IS-U solution design, E2E testing and go-live, with a full view of the <strong>Salesforce ↔ SAP</strong> flow and the <strong>Switching</strong> processes with distribution operators.",
  "proj.2.d": "Billing and customer service AMS: backlog management, SLAs and B&amp;I and CS functional desks.",
  "proj.3.d": "Functional support, incident resolution and enhancements in CS, DM and EDM.",
  "proj.4.d": "Functional consulting and QA for Utilities processes, integrations via Web Services.",
  "proj.5.d": "User support, security and functional documentation.",
  "proj.6.sector": "Water industry",
  "proj.6.d": "SAP IS-U consulting for the water utility sector: incidents, requirements and training.",
  "proj.7.type": ".NET / Java development",
  "proj.7.d": "Back-end development project with a SQL database.",
  "proj.github": "View on GitHub →",
  "chip.security": "Security",
  "chip.support": "Support",
  "chip.water": "Water",
  "skills.title": "Skills &amp; Education",
  "skills.dev": "Development",
  "skills.tools": "Tools",
  "skills.edu": "Education",
  "edu.1": "<strong>Bachelor's in Data Science</strong><br />Universidad del Gran Rosario · 2024 — Present (thesis defense)",
  "edu.2": "<strong>University Technical Degree in Programming</strong><br />UTN — FRGP · 2021 — 2024",
  "skills.lang": "Languages",
  "skills.langs": "Spanish (native) · English (intermediate)",
  "contact.title": "Contact",
  "contact.intro": "Do you have an SAP IS-U / S/4HANA project or a job opportunity? Send me a message and it will go straight to my inbox.",
  "form.name": "Name",
  "form.subject": "Subject",
  "form.message": "Message",
  "form.send": "Send message",
};

const UI = {
  es: {
    title: "Gabriel Vargas | Senior Consultant SAP IS-U",
    desc: "Gabriel Vargas - Senior Consultant SAP IS-U / S/4HANA Utilities en Deloitte. Experiencia en CS, DM, EDM, Billing & Invoicing, .NET, Java y SQL.",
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
    title: "Gabriel Vargas | Senior SAP IS-U Consultant",
    desc: "Gabriel Vargas - Senior SAP IS-U / S/4HANA Utilities Consultant at Deloitte. Experience in CS, DM, EDM, Billing & Invoicing, .NET, Java and SQL.",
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

function applyLang(next) {
  lang = next;
  const dict = lang === "en" ? EN : ES;
  i18nEls.forEach((el) => {
    const v = dict[el.dataset.i18n];
    if (v !== undefined) el.innerHTML = v; // trusted, static strings only
  });
  document.documentElement.lang = lang;
  document.title = UI[lang].title;
  document.querySelector('meta[name="description"]').content = UI[lang].desc;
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
const years = Math.floor((Date.now() - CAREER_START) / (365.25 * 24 * 3600 * 1000));
document.getElementById("years").textContent = `${years}+`;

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
