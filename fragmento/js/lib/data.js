// Loads the store data (site.json + products.json) and applies the brand theme.

export async function loadData(base = "") {
  const params = new URLSearchParams(location.search);
  const local = ["127.0.0.1", "localhost"].includes(location.hostname);
  if (params.has("preview") && local) {
    // Draft opened from the admin panel's "Vista previa" button (only on the owner's computer)
    try {
      const draft = JSON.parse(localStorage.getItem("fragmento-preview") || "null");
      if (draft?.site && draft?.products) return { ...draft, preview: true };
    } catch { /* fall through to the published data */ }
  }
  const get = async (file) => {
    const r = await fetch(`${base}data/${file}`, { cache: "no-cache" });
    if (!r.ok) throw new Error(`No se pudo cargar ${file}`);
    return r.json();
  };
  const [site, catalog] = await Promise.all([get("site.json"), get("products.json")]);
  return { site, products: catalog.products || [], preview: false };
}

const FONT_RE = /^[A-Za-z0-9 ]{2,40}$/;

export function applyTheme(site, root = document.documentElement) {
  const c = site?.theme?.colors || {};
  const map = { background: "--bg", surface: "--surface", text: "--ink", muted: "--muted", primary: "--primary", accent: "--accent", highlight: "--highlight" };
  for (const [k, v] of Object.entries(map)) {
    if (/^#[0-9a-f]{6}$/i.test(c[k] || "")) root.style.setProperty(v, c[k]);
  }
  const f = site?.theme?.fonts || {};
  const families = [f.heading, f.body].filter((x) => FONT_RE.test(x || ""));
  if (FONT_RE.test(f.heading || "")) root.style.setProperty("--font-heading", `"${f.heading}", Georgia, serif`);
  if (FONT_RE.test(f.body || "")) root.style.setProperty("--font-body", `"${f.body}", system-ui, sans-serif`);
  if (families.length && !document.getElementById("brand-fonts")) {
    const link = document.createElement("link");
    link.id = "brand-fonts";
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?" +
      [...new Set(families)].map((x) => `family=${encodeURIComponent(x)}:wght@400;500;600`).join("&") + "&display=swap";
    document.head.appendChild(link);
  }
}
