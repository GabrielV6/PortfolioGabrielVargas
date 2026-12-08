// Fragmento · Supabase Edge Function entry point.
// Deploy: supabase functions deploy fragmento-api --no-verify-jwt
// Secrets: see fragmento/README.md ("Variables de entorno").
import { handle, type Catalog, type Deps } from "./handler.ts";

const env = (k: string) => Deno.env.get(k);

function serviceHeaders(): Record<string, string> {
  const key = env("SUPABASE_SERVICE_ROLE_KEY") || "";
  const h: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (key.split(".").length === 3) h.Authorization = `Bearer ${key}`; // legacy JWT keys
  return h;
}

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, { ...init, headers: { ...serviceHeaders(), ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`DB ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.status === 204 ? null : r.json();
}

let cache: { at: number; data: Catalog } | null = null;
async function fetchCatalog(): Promise<Catalog> {
  if (cache && Date.now() - cache.at < 60_000) return cache.data;
  const base = (env("CATALOG_URL") || "").replace(/\/?$/, "/");
  if (!base.startsWith("https://")) throw new Error("CATALOG_URL no configurada");
  const bust = `?t=${Date.now()}`;
  const [p, s] = await Promise.all([fetch(`${base}data/products.json${bust}`), fetch(`${base}data/site.json${bust}`)]);
  if (!p.ok || !s.ok) throw new Error("No se pudo leer el catálogo publicado");
  const data = { products: (await p.json()).products || [], site: await s.json() };
  cache = { at: Date.now(), data };
  return data;
}

const deps: Deps = {
  env,
  fetchCatalog,
  db: {
    ping: async () => { await rest("orders?select=id&limit=1"); },
    rateHit: async (key, windowSeconds, max) =>
      (await rest("rpc/rate_limit_hit", { method: "POST", body: JSON.stringify({ p_key: key, p_window_seconds: windowSeconds, p_max: max }) })) === true,
    insert: async (table, row) => {
      const res = await rest(table, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
      return res[0];
    },
    markNotified: async (table, id, notified) => {
      await rest(`${table}?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ notified }) });
    },
  },
  notify: {
    // Official WhatsApp Business Cloud API (Meta). Business-initiated messages require an approved template.
    whatsapp: async (template, params) => {
      const token = env("WHATSAPP_TOKEN"), phoneId = env("WHATSAPP_PHONE_NUMBER_ID"), to = (env("OWNER_WHATSAPP") || "").replace(/\D/g, "");
      if (!token || !phoneId || !to) return "no configurado";
      const r = await fetch(`https://graph.facebook.com/${env("WHATSAPP_API_VERSION") || "v23.0"}/${phoneId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp", to, type: "template",
          template: {
            name: template,
            language: { code: env("WHATSAPP_TEMPLATE_LANG") || "es_AR" },
            components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
          },
        }),
      });
      if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${(await r.text()).slice(0, 200)}`);
      return "enviado";
    },
    // Backup channel by email (Resend).
    email: async (subject, text, html, replyTo) => {
      const key = env("RESEND_API_KEY"), to = env("OWNER_EMAIL");
      if (!key || !to) return "no configurado";
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: env("EMAIL_FROM") || "Fragmento <onboarding@resend.dev>",
          to: to.split(",").map((s) => s.trim()),
          subject, text, html,
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
      });
      if (!r.ok) throw new Error(`Email ${r.status}: ${(await r.text()).slice(0, 200)}`);
      return "enviado";
    },
  },
  verifyTurnstile: async (token, ip) => {
    const form = new FormData();
    form.append("secret", env("TURNSTILE_SECRET") || "");
    form.append("response", token);
    if (ip !== "unknown") form.append("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    return r.ok && (await r.json()).success === true;
  },
};

Deno.serve(async (req) => {
  try {
    return await handle(req, deps);
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ ok: false, error: "No pudimos registrar tu solicitud. Probá de nuevo en unos minutos." }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": req.headers.get("Origin") || "*" },
    });
  }
});
