// Fragmento · request handler (orders and out-of-stock requests).
// Pure logic with injected dependencies so it can be tested without Supabase/Meta/Resend.

export type Env = (key: string) => string | undefined;

export interface Product {
  id: string; name: string; price: number; status: string; archived?: boolean; stock?: number | null;
}
export interface Catalog {
  products: Product[];
  site?: { brand?: { name?: string }; orders?: { currency?: string; locale?: string; maxQtyPerItem?: number; maxDistinctItems?: number } };
}
export interface Deps {
  env: Env;
  now?: () => number;
  fetchCatalog: () => Promise<Catalog>;
  db: {
    ping: () => Promise<void>;
    rateHit: (key: string, windowSeconds: number, max: number) => Promise<boolean>;
    insert: (table: "orders" | "waitlist", row: Record<string, unknown>) => Promise<Record<string, unknown>>;
    markNotified: (table: "orders" | "waitlist", id: string, notified: Record<string, unknown>) => Promise<void>;
  };
  notify: {
    whatsapp: (template: string, params: string[]) => Promise<string>;
    email: (subject: string, text: string, html: string, replyTo?: string) => Promise<string>;
  };
  verifyTurnstile: (token: string, ip: string) => Promise<boolean>;
}

// ------------------------------------------------------------------ validation (mirrors js/lib/validate.js)
const LIMITS = { name: 80, email: 120, comments: 500 };
const clean = (v: unknown, max: number) =>
  String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const digits = (v: string) => v.replace(/\D/g, "");

export function validateContact(input: Record<string, unknown>, requirePhone: boolean) {
  const errors: Record<string, string> = {};
  const name = clean(input?.name, LIMITS.name + 1);
  const phone = clean(input?.phone, 31);
  const email = clean(input?.email, LIMITS.email + 1).toLowerCase();
  const comments = clean(input?.comments, LIMITS.comments + 1);
  if (name.length < 3 || name.length > LIMITS.name || !/\p{L}/u.test(name) || name.split(/\s+/).length < 2) {
    errors.name = "Escribí tu nombre y apellido.";
  }
  if (phone) {
    const d = digits(phone);
    if (phone.length > 30 || !/^[+\d\s().-]+$/.test(phone) || d.length < 8 || d.length > 15) errors.phone = "Revisá el número (con código de área).";
  } else if (requirePhone) {
    errors.phone = "Necesitamos un WhatsApp o teléfono para contactarte.";
  }
  if (email && (email.length > LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))) errors.email = "El correo no parece válido.";
  if (!requirePhone && !phone && !email) errors.phone = "Dejanos un WhatsApp, teléfono o correo.";
  if (comments.length > LIMITS.comments) errors.comments = `Máximo ${LIMITS.comments} caracteres.`;
  return { ok: Object.keys(errors).length === 0, errors, value: { name, phone, email, comments } };
}

const visible = (p?: Product) => !!p && !p.archived && (p.status === "available" || p.status === "sold_out");
const effectiveStatus = (p: Product) => (p.status === "available" && p.stock != null && p.stock <= 0 ? "sold_out" : p.status);

export function priceOrder(catalog: Catalog, rawItems: unknown) {
  const cfg = catalog.site?.orders || {};
  const maxQty = Number(cfg.maxQtyPerItem) || 10;
  const maxDistinct = Number(cfg.maxDistinctItems) || 20;
  if (!Array.isArray(rawItems) || rawItems.length === 0) return { error: "Tu pedido está vacío." };
  const qtyById = new Map<string, number>();
  for (const it of rawItems) {
    const id = String((it as Record<string, unknown>)?.id ?? "");
    const qty = (it as Record<string, unknown>)?.qty;
    if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(id) || !Number.isInteger(qty) || (qty as number) < 1 || (qty as number) > 999) {
      return { error: "El pedido tiene datos no válidos." };
    }
    qtyById.set(id, (qtyById.get(id) || 0) + (qty as number));
  }
  if (qtyById.size > maxDistinct) return { error: `Podés pedir hasta ${maxDistinct} piezas distintas por pedido.` };

  const byId = new Map(catalog.products.map((p) => [p.id, p]));
  const unavailable: string[] = [];
  const names: string[] = [];
  const lines = [];
  let total = 0;
  for (const [id, qty] of qtyById) {
    const p = byId.get(id);
    const limit = p && p.stock != null ? Math.min(maxQty, p.stock) : maxQty;
    if (!p || !visible(p) || effectiveStatus(p) !== "available" || qty > limit) {
      unavailable.push(id);
      names.push(p?.name || id);
      continue;
    }
    const unitPrice = Number(p.price) || 0;
    const subtotal = Math.round(unitPrice * qty * 100) / 100;
    total += subtotal;
    lines.push({ id, name: p.name, qty, unitPrice, subtotal });
  }
  if (unavailable.length) {
    return { unavailable, error: `Algunas piezas ya no están disponibles en esa cantidad: ${names.join(", ")}. Actualizamos tu pedido.` };
  }
  return { lines, total: Math.round(total * 100) / 100 };
}

// WhatsApp template parameters cannot contain new lines, tabs or more than 4 spaces in a row, nor be empty.
export function waParam(v: unknown, max = 700) {
  const s = String(v ?? "").replace(/[\r\n\t]+/g, " · ").replace(/ {4,}/g, "   ").trim().slice(0, max);
  return s || "-";
}

export function money(n: number, currency = "ARS", locale = "es-AR") {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
  } catch {
    return `${currency} ${n}`;
  }
}

const escHtml = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ------------------------------------------------------------------ http
function json(status: number, body: unknown, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}

function corsHeaders(req: Request, env: Env) {
  const origin = req.headers.get("Origin") || "";
  const allowed = (env("ALLOWED_ORIGINS") || "").split(",").map((s) => s.trim()).filter(Boolean);
  const ok = !origin || allowed.length === 0 || allowed.includes(origin);
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
  if (origin && ok) headers["Access-Control-Allow-Origin"] = origin;
  return { ok, headers };
}

function clientIp(req: Request) {
  return req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
}

const MAX_BODY = 20_000;

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const { env } = deps;
  const now = deps.now || Date.now;
  const { ok: originOk, headers: cors } = corsHeaders(req, env);
  if (req.method === "OPTIONS") return new Response(null, { status: originOk ? 204 : 403, headers: cors });

  if (req.method === "GET") {
    // Health check (used by the keep-alive workflow so the free Supabase project is not paused)
    try {
      await deps.db.ping();
      return json(200, { ok: true }, cors);
    } catch {
      return json(503, { ok: false }, cors);
    }
  }
  if (req.method !== "POST") return json(405, { ok: false, error: "Método no permitido." }, cors);
  if (!originOk) return json(403, { ok: false, error: "Origen no permitido." }, cors);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json(413, { ok: false, error: "Solicitud demasiado grande." }, cors);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
  } catch {
    return json(400, { ok: false, error: "Solicitud no válida." }, cors);
  }

  const type = body.type;
  if (type !== "order" && type !== "waitlist") return json(400, { ok: false, error: "Solicitud no válida." }, cors);

  // --- anti-spam: honeypot, minimum fill time, captcha (optional) and rate limit per IP
  if (body.website) return json(400, { ok: false, error: "No pudimos procesar la solicitud." }, cors);
  const started = Number(body.startedAt);
  if (!Number.isFinite(started) || now() - started < 3000) {
    return json(400, { ok: false, error: "Esperá unos segundos y volvé a intentarlo." }, cors);
  }
  const ip = clientIp(req);
  if (env("TURNSTILE_SECRET")) {
    const token = String(body.turnstileToken || "");
    if (!token || !(await deps.verifyTurnstile(token, ip))) {
      return json(400, { ok: false, error: "No pudimos verificar que no sos un robot. Recargá la página y probá de nuevo." }, cors);
    }
  }
  const ipKey = await sha256(`${env("RATE_SALT") || "fragmento"}|${ip}`);
  const [burst, daily] = type === "order" ? [[600, 5], [86400, 20]] : [[3600, 10], [86400, 30]];
  if (!(await deps.db.rateHit(`${type}:${ipKey}:b`, burst[0], burst[1])) || !(await deps.db.rateHit(`${type}:${ipKey}:d`, daily[0], daily[1]))) {
    return json(429, { ok: false, error: "Recibimos muchas solicitudes desde tu conexión. Probá de nuevo más tarde o escribinos por Instagram." }, cors);
  }

  const contact = validateContact((body.customer || {}) as Record<string, unknown>, type === "order");
  if (!contact.ok) return json(400, { ok: false, error: "Revisá los datos marcados.", fields: contact.errors }, cors);
  const c = contact.value;

  let catalog: Catalog;
  try {
    catalog = await deps.fetchCatalog();
  } catch {
    return json(503, { ok: false, error: "La tienda no está disponible en este momento. Probá de nuevo en unos minutos." }, cors);
  }
  const brand = catalog.site?.brand?.name || "Fragmento";
  const currency = catalog.site?.orders?.currency || "ARS";
  const locale = catalog.site?.orders?.locale || "es-AR";
  const adminUrl = (env("ADMIN_URL") || "").replace(/\/?$/, "/");

  if (type === "waitlist") {
    const p = catalog.products.find((x) => x.id === body.productId && visible(x));
    if (!p) return json(400, { ok: false, error: "Esa pieza ya no está en el catálogo." }, cors);
    const row = await deps.db.insert("waitlist", {
      product_id: p.id, product_name: p.name, customer_name: c.name,
      customer_phone: c.phone || null, customer_email: c.email || null, comments: c.comments || null,
    });
    const contactTxt = [c.phone, c.email].filter(Boolean).join(" / ");
    const link = adminUrl ? `${adminUrl}#espera` : "";
    const notified = await notifyAll(deps, env("WHATSAPP_TEMPLATE_WAITLIST") || "nueva_solicitud",
      [p.name, c.name, contactTxt, c.comments, link || "-"].map((v) => waParam(v)),
      `${brand}: pedido de pieza agotada (${p.name})`,
      [`Nueva solicitud de pieza agotada`, `Producto: ${p.name}`, `Cliente: ${c.name}`, `Contacto: ${contactTxt}`, `Comentarios: ${c.comments || "-"}`, link ? `Ver en el panel: ${link}` : ""].filter(Boolean).join("\n"),
      c.email);
    await deps.db.markNotified("waitlist", String(row.id), notified).catch(() => {});
    return json(200, { ok: true }, cors);
  }

  const priced = priceOrder(catalog, body.items);
  if ("error" in priced && priced.error) {
    const status = priced.unavailable ? 409 : 400;
    return json(status, { ok: false, code: priced.unavailable ? "unavailable" : "invalid", error: priced.error, fields: priced.unavailable ? { unavailable: priced.unavailable } : null }, cors);
  }
  const { lines, total } = priced as { lines: { id: string; name: string; qty: number; unitPrice: number; subtotal: number }[]; total: number };
  const row = await deps.db.insert("orders", {
    customer_name: c.name, customer_phone: c.phone, customer_email: c.email || null, comments: c.comments || null,
    items: lines, total, currency,
  });
  const orderNumber = String(row.order_number);
  const link = adminUrl ? `${adminUrl}#pedido=${encodeURIComponent(orderNumber)}` : "";
  const itemsTxt = lines.map((l) => `${l.qty} x ${l.name} (${money(l.unitPrice, currency, locale)})`);
  const totalTxt = money(total, currency, locale);
  const notified = await notifyAll(deps, env("WHATSAPP_TEMPLATE_ORDER") || "nuevo_pedido",
    [orderNumber, c.name, c.phone, c.email || "-", itemsTxt.join(" · "), totalTxt, c.comments || "-", link || "-"].map((v) => waParam(v)),
    `${brand}: nuevo pedido ${orderNumber}`,
    [`Nuevo pedido recibido: ${orderNumber}`, `Cliente: ${c.name}`, `Teléfono: ${c.phone}`, `Email: ${c.email || "-"}`, "", "Productos:", ...itemsTxt.map((t) => `  • ${t}`), "",
      `Importe estimado: ${totalTxt}`, `Comentarios: ${c.comments || "-"}`, link ? `Ver el pedido en el panel: ${link}` : ""].join("\n").trim(),
    c.email);
  await deps.db.markNotified("orders", String(row.id), notified).catch(() => {});
  return json(200, {
    ok: true,
    order: { orderNumber, createdAt: row.created_at, items: lines, total, currency, status: "pendiente" },
  }, cors);
}

// Sends WhatsApp + email in parallel; a failure in one channel never blocks the order.
async function notifyAll(deps: Deps, template: string, waParams: string[], subject: string, text: string, replyTo?: string) {
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">${escHtml(text).replace(/\n/g, "<br>")
    .replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</div>`;
  const [wa, mail] = await Promise.allSettled([
    withTimeout(deps.notify.whatsapp(template, waParams), 8000),
    withTimeout(deps.notify.email(subject, text, html, replyTo || undefined), 8000),
  ]);
  const show = (r: PromiseSettledResult<string>) => (r.status === "fulfilled" ? r.value : `error: ${String((r.reason as Error)?.message || r.reason).slice(0, 200)}`);
  return { whatsapp: show(wa), email: show(mail), at: new Date().toISOString() };
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const t = new Promise<T>((_, rej) => { timer = setTimeout(() => rej(new Error("timeout")), ms); });
  return Promise.race([p, t]).finally(() => clearTimeout(timer));
}
