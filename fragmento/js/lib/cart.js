// Shopping cart kept in the visitor's browser (localStorage). Prices always come
// from the current catalog; the backend recalculates them again on submit.
import { isPurchasable, maxQty } from "./catalog.js";

const KEY = "fragmento-cart";

export function createCart(storage = globalThis.localStorage) {
  let items = [];
  try {
    const raw = JSON.parse(storage?.getItem(KEY) || "[]");
    if (Array.isArray(raw)) items = raw.filter((i) => i && typeof i.id === "string" && Number.isInteger(i.qty) && i.qty > 0);
  } catch { /* corrupted storage: start empty */ }

  const persist = () => { try { storage?.setItem(KEY, JSON.stringify(items)); } catch { /* private mode */ } };

  return {
    get items() { return items.map((i) => ({ ...i })); },
    count() { return items.reduce((s, i) => s + i.qty, 0); },
    qtyOf(id) { return items.find((i) => i.id === id)?.qty || 0; },

    add(product, qty, orders) {
      if (!isPurchasable(product)) return 0;
      const max = maxQty(product, orders);
      const current = this.qtyOf(product.id);
      const next = Math.min(max, current + Math.max(1, qty | 0));
      if (current) items.find((i) => i.id === product.id).qty = next;
      else items.push({ id: product.id, qty: next });
      persist();
      return next;
    },

    setQty(product, qty, orders) {
      const q = Math.min(maxQty(product, orders), qty | 0);
      if (q <= 0) return this.remove(product.id);
      const it = items.find((i) => i.id === product.id);
      if (it) { it.qty = q; persist(); }
    },

    remove(id) { items = items.filter((i) => i.id !== id); persist(); },
    clear() { items = []; persist(); },

    // Match the cart against the latest catalog: drop pieces that are no longer
    // purchasable and lower quantities above the current stock.
    reconcile(products, orders) {
      const byId = new Map((products || []).map((p) => [p.id, p]));
      const removed = [];
      const adjusted = [];
      items = items.filter((i) => {
        const p = byId.get(i.id);
        if (!p || !isPurchasable(p)) { removed.push(p?.name || i.id); return false; }
        const max = maxQty(p, orders);
        if (i.qty > max) { i.qty = max; adjusted.push(p.name); }
        return i.qty > 0;
      });
      persist();
      return { removed, adjusted };
    },

    lines(products) {
      const byId = new Map((products || []).map((p) => [p.id, p]));
      return items.filter((i) => byId.has(i.id)).map((i) => ({ product: byId.get(i.id), qty: i.qty }));
    },
  };
}

export function cartTotal(lines) {
  return lines.reduce((s, l) => s + (Number(l.product.price) || 0) * l.qty, 0);
}
