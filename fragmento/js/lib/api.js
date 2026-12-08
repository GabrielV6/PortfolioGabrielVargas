// Calls to the secure backend (Supabase Edge Function "fragmento-api").
import { formatPrice } from "./util.js";
import { cartTotal } from "./cart.js";

export function backendReady(site) {
  return /^https:\/\//.test(site?.backend?.apiUrl || "");
}

export async function sendRequest(site, payload, { timeoutMs = 25000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const headers = { "Content-Type": "application/json" };
  if (site.backend.supabaseAnonKey) headers.apikey = site.backend.supabaseAnonKey;
  try {
    const r = await fetch(site.backend.apiUrl, { method: "POST", headers, body: JSON.stringify(payload), signal: ctrl.signal });
    let data = {};
    try { data = await r.json(); } catch { /* non JSON error page */ }
    if (!r.ok || !data.ok) {
      const err = new Error(data.error || "No pudimos registrar tu solicitud. Probá de nuevo en unos minutos.");
      err.fields = data.fields || null;
      err.code = data.code || r.status;
      throw err;
    }
    return data;
  } catch (e) {
    if (e.name === "AbortError") throw new Error("La conexión tardó demasiado. Revisá tu internet y probá de nuevo.");
    if (e instanceof TypeError) throw new Error("No hay conexión con el servidor. Probá de nuevo en unos minutos.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// Plain-text summary used when online orders are not enabled yet (sent by the customer via Instagram/WhatsApp).
export function orderText(site, lines, contact) {
  const o = site.orders;
  const rows = lines.map((l) => `• ${l.qty} × ${l.product.name} (${formatPrice(l.product.price, o)})`);
  return [
    `Hola ${site.brand.name}! Quiero hacer este pedido:`,
    ...rows,
    `Importe estimado: ${formatPrice(cartTotal(lines), o)}`,
    contact?.name ? `Nombre: ${contact.name}` : "",
    contact?.phone ? `Teléfono: ${contact.phone}` : "",
    contact?.email ? `Email: ${contact.email}` : "",
    contact?.comments ? `Comentarios: ${contact.comments}` : "",
  ].filter(Boolean).join("\n");
}
