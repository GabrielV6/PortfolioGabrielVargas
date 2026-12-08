// Run: deno test supabase/functions/fragmento-api/handler.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import { handle, priceOrder, waParam, type Deps } from "./handler.ts";

const NOW = 1_800_000_000_000;
const catalog = {
  site: { brand: { name: "Fragmento" }, orders: { currency: "ARS", locale: "es-AR", maxQtyPerItem: 5, maxDistinctItems: 3 } },
  products: [
    { id: "taza", name: "Taza", price: 1000, status: "available", stock: 2 },
    { id: "vaso", name: "Vaso", price: 2500, status: "available", stock: null },
    { id: "plato", name: "Plato", price: 3000, status: "sold_out", stock: null },
    { id: "oculto", name: "Oculto", price: 10, status: "disabled", stock: null },
    { id: "sin-stock", name: "Sin stock", price: 10, status: "available", stock: 0 },
  ],
};

function makeDeps(over: Partial<Deps> = {}, envVars: Record<string, string> = {}) {
  const inserted: { table: string; row: Record<string, unknown> }[] = [];
  const sent: { channel: string; args: unknown[] }[] = [];
  let hits = 0;
  const deps: Deps = {
    env: (k) => ({ ADMIN_URL: "https://x.test/admin", ALLOWED_ORIGINS: "https://shop.test", ...envVars })[k],
    now: () => NOW,
    fetchCatalog: async () => structuredClone(catalog),
    db: {
      ping: async () => {},
      rateHit: async () => ++hits <= 100,
      insert: async (table, row) => {
        inserted.push({ table, row });
        return { id: "uuid-1", order_number: "FRG-2026-00001", created_at: "2026-12-08T10:00:00Z", ...row };
      },
      markNotified: async () => {},
    },
    notify: {
      whatsapp: async (...args) => { sent.push({ channel: "wa", args }); return "enviado"; },
      email: async (...args) => { sent.push({ channel: "email", args }); return "enviado"; },
    },
    verifyTurnstile: async (token) => token === "good",
    ...over,
  };
  return { deps, inserted, sent };
}

const customer = { name: "Ana Pérez", phone: "+54 9 11 2345-6789", email: "ana@example.com", comments: "Para regalo\nsi es posible" };
const req = (body: unknown, origin = "https://shop.test") =>
  new Request("https://fn.test", { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(body) });
const order = (extra: Record<string, unknown> = {}) => ({ type: "order", items: [{ id: "taza", qty: 2 }, { id: "vaso", qty: 1 }], customer, startedAt: NOW - 10_000, ...extra });

Deno.test("creates an order with server-side prices and notifies both channels", async () => {
  const { deps, inserted, sent } = makeDeps();
  const res = await handle(req(order({ items: [{ id: "taza", qty: 2, price: 1 }, { id: "vaso", qty: 1 }] })), deps);
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.order.orderNumber, "FRG-2026-00001");
  assertEquals(body.order.total, 4500); // client "price: 1" is ignored
  assertEquals(inserted[0].table, "orders");
  assertEquals(inserted[0].row.total, 4500);
  assertEquals(res.headers.get("Access-Control-Allow-Origin"), "https://shop.test");
  const wa = sent.find((s) => s.channel === "wa")!;
  const params = wa.args[1] as string[];
  assertEquals(wa.args[0], "nuevo_pedido");
  assertEquals(params.length, 8);
  assert(params.every((p) => !/[\n\t]/.test(p) && p.length > 0));
  assertEquals(params[7], "https://x.test/admin/#pedido=FRG-2026-00001");
  assert(sent.some((s) => s.channel === "email"));
});

Deno.test("rejects sold out, disabled, zero-stock and over-stock items with 409", async () => {
  for (const items of [[{ id: "plato", qty: 1 }], [{ id: "oculto", qty: 1 }], [{ id: "sin-stock", qty: 1 }], [{ id: "taza", qty: 3 }], [{ id: "nope", qty: 1 }]]) {
    const { deps, inserted } = makeDeps();
    const res = await handle(req(order({ items })), deps);
    assertEquals(res.status, 409);
    const body = await res.json();
    assertEquals(body.code, "unavailable");
    assertEquals(inserted.length, 0);
  }
});

Deno.test("merges duplicated lines before checking stock", () => {
  const r = priceOrder(catalog, [{ id: "taza", qty: 1 }, { id: "taza", qty: 2 }]);
  assertEquals((r as { unavailable: string[] }).unavailable, ["taza"]);
});

Deno.test("validates quantities, distinct items and customer data", async () => {
  const bad = [
    order({ items: [{ id: "taza", qty: 0 }] }),
    order({ items: [{ id: "taza", qty: 1.5 }] }),
    order({ items: [{ id: "../x", qty: 1 }] }),
    order({ items: [] }),
    order({ items: [{ id: "taza", qty: 1 }, { id: "vaso", qty: 1 }, { id: "a", qty: 1 }, { id: "b", qty: 1 }] }),
    order({ customer: { ...customer, name: "Ana" } }),
    order({ customer: { ...customer, phone: "" } }),
    order({ customer: { ...customer, phone: "<script>" } }),
    order({ customer: { ...customer, email: "no-es-mail" } }),
    order({ customer: { ...customer, comments: "x".repeat(501) } }),
  ];
  for (const b of bad) {
    const { deps, inserted } = makeDeps();
    const res = await handle(req(b), deps);
    assertEquals(res.status, 400, JSON.stringify(b).slice(0, 120));
    assertEquals(inserted.length, 0);
  }
});

Deno.test("anti-spam: honeypot, too fast, rate limit, captcha, origin and body size", async () => {
  let r = await handle(req(order({ website: "http://spam" })), makeDeps().deps);
  assertEquals(r.status, 400);
  r = await handle(req(order({ startedAt: NOW - 500 })), makeDeps().deps);
  assertEquals(r.status, 400);
  r = await handle(req(order()), makeDeps({ db: { ...makeDeps().deps.db, rateHit: async () => false } }).deps);
  assertEquals(r.status, 429);
  r = await handle(req(order({ turnstileToken: "bad" })), makeDeps({}, { TURNSTILE_SECRET: "s" }).deps);
  assertEquals(r.status, 400);
  r = await handle(req(order({ turnstileToken: "good" })), makeDeps({}, { TURNSTILE_SECRET: "s" }).deps);
  assertEquals(r.status, 200);
  r = await handle(req(order(), "https://evil.test"), makeDeps().deps);
  assertEquals(r.status, 403);
  r = await handle(req({ ...order(), comments: "x".repeat(30_000) }), makeDeps().deps);
  assertEquals(r.status, 413);
  r = await handle(new Request("https://fn.test", { method: "POST", body: "{not json" }), makeDeps().deps);
  assertEquals(r.status, 400);
});

Deno.test("order is still saved when notifications fail", async () => {
  const { deps, inserted } = makeDeps({
    notify: { whatsapp: () => Promise.reject(new Error("meta down")), email: () => Promise.reject(new Error("smtp down")) },
  });
  let notified: Record<string, unknown> = {};
  deps.db.markNotified = async (_t, _id, n) => { notified = n; };
  const res = await handle(req(order()), deps);
  assertEquals(res.status, 200);
  assertEquals(inserted.length, 1);
  assert(String(notified.whatsapp).startsWith("error"));
});

Deno.test("waitlist accepts sold-out pieces with phone or email only", async () => {
  const { deps, inserted, sent } = makeDeps();
  const res = await handle(req({ type: "waitlist", productId: "plato", customer: { name: "Luis Gómez", email: "luis@example.com" }, startedAt: NOW - 9000 }), deps);
  assertEquals(res.status, 200);
  assertEquals(inserted[0].table, "waitlist");
  assertEquals(inserted[0].row.product_name, "Plato");
  assertEquals(inserted[0].row.customer_phone, null);
  assertEquals(sent.find((s) => s.channel === "wa")!.args[0], "nueva_solicitud");
  const none = await handle(req({ type: "waitlist", productId: "plato", customer: { name: "Luis Gómez" }, startedAt: NOW - 9000 }), makeDeps().deps);
  assertEquals(none.status, 400);
  const hidden = await handle(req({ type: "waitlist", productId: "oculto", customer: { name: "Luis Gómez", email: "l@x.io" }, startedAt: NOW - 9000 }), makeDeps().deps);
  assertEquals(hidden.status, 400);
});

Deno.test("health check and CORS preflight", async () => {
  const { deps } = makeDeps();
  assertEquals((await handle(new Request("https://fn.test"), deps)).status, 200);
  const pre = await handle(new Request("https://fn.test", { method: "OPTIONS", headers: { Origin: "https://shop.test" } }), deps);
  assertEquals(pre.status, 204);
  const evil = await handle(new Request("https://fn.test", { method: "OPTIONS", headers: { Origin: "https://evil.test" } }), deps);
  assertEquals(evil.status, 403);
});

Deno.test("waParam strips new lines and never returns empty", () => {
  assertEquals(waParam("a\nb\tc"), "a · b · c");
  assertEquals(waParam(""), "-");
  assertEquals(waParam("x     y"), "x   y");
});
