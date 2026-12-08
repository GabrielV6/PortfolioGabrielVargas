// Catalog rules shared by the store, the admin panel and (mirrored) the backend.

export const STATUS = {
  available: { label: "Disponible", publicLabel: "Disponible" },
  sold_out: { label: "Agotado", publicLabel: "Agotado" },
  disabled: { label: "Desactivado", publicLabel: "" },
};

export function isVisible(p) {
  return !!p && !p.archived && (p.status === "available" || p.status === "sold_out");
}

// A product marked available but with stock 0 behaves as sold out.
export function effectiveStatus(p) {
  if (p?.status === "available" && p.stock != null && p.stock <= 0) return "sold_out";
  return p?.status;
}

export function isPurchasable(p) {
  return isVisible(p) && effectiveStatus(p) === "available";
}

// Max units a customer can request: limited by stock (if tracked) and by the store setting.
export function maxQty(p, orders = {}) {
  const cap = Number(orders.maxQtyPerItem) || 10;
  return p && p.stock != null ? Math.max(0, Math.min(cap, p.stock)) : cap;
}

export function publicProducts(products) {
  return (products || []).filter(isVisible);
}

export function images(p) {
  return (p?.media || []).filter((m) => m.type === "image");
}

export function cover(p) {
  return images(p)[0] || null;
}

export function categoryName(site, id) {
  return (site?.categories || []).find((c) => c.id === id)?.name || "";
}
