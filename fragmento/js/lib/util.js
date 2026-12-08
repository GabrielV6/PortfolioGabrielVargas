// Small helpers shared by the store and the admin panel.

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function formatPrice(amount, orders = {}) {
  const n = Number(amount) || 0;
  try {
    return new Intl.NumberFormat(orders.locale || "es-AR", {
      style: "currency",
      currency: orders.currency || "ARS",
      maximumFractionDigits: Number.isInteger(n) ? 0 : 2,
    }).format(n);
  } catch {
    return `$ ${n}`;
  }
}

export function slugify(text) {
  return String(text || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60) || "pieza";
}

// Paragraphs separated by blank lines, escaped.
export function paragraphs(text) {
  return String(text || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
}

export function instagramHandle(url) {
  const m = String(url || "").match(/instagram\.com\/([^/?#]+)/i);
  return m ? "@" + m[1] : "";
}

export function waLink(number, text) {
  const digits = String(number || "").replace(/\D/g, "");
  if (!digits) return "";
  return `https://wa.me/${digits}${text ? "?text=" + encodeURIComponent(text) : ""}`;
}

// Only http(s) or site-relative paths can be used as media/link URLs.
export function safeUrl(url) {
  const u = String(url || "").trim();
  if (/^https?:\/\//i.test(u)) return u;
  if (/^(media|assets)\/[\w\-./]+$/.test(u) && !u.includes("..")) return u;
  return "";
}

// Turn a YouTube/Vimeo page link into an embeddable player URL.
export function embedUrl(url) {
  const u = String(url || "");
  let m = u.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/i);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (m) return `https://player.vimeo.com/video/${m[1]}`;
  return "";
}
