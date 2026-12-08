// Customer data validation. The backend (supabase/functions/fragmento-api) applies the same rules.

export const LIMITS = { name: 80, email: 120, comments: 500 };

export function cleanText(v, max) {
  return String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}

export function phoneDigits(v) {
  return String(v ?? "").replace(/\D/g, "");
}

export function validateContact(input, { requirePhone = true } = {}) {
  const errors = {};
  const name = cleanText(input.name, LIMITS.name + 1);
  const phoneRaw = cleanText(input.phone, 30);
  const email = cleanText(input.email, LIMITS.email + 1).toLowerCase();
  const comments = cleanText(input.comments, LIMITS.comments + 1);

  if (name.length < 3 || name.length > LIMITS.name || !/\p{L}/u.test(name) || name.split(/\s+/).length < 2) {
    errors.name = "Escribí tu nombre y apellido.";
  }
  if (phoneRaw) {
    const d = phoneDigits(phoneRaw);
    if (!/^[+\d\s().-]+$/.test(phoneRaw) || d.length < 8 || d.length > 15) errors.phone = "Revisá el número (con código de área).";
  } else if (requirePhone) {
    errors.phone = "Necesitamos un WhatsApp o teléfono para contactarte.";
  }
  if (email && (email.length > LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))) errors.email = "El correo no parece válido.";
  if (!requirePhone && !phoneRaw && !email) errors.phone = "Dejanos un WhatsApp, teléfono o correo.";
  if (comments.length > LIMITS.comments) errors.comments = `Máximo ${LIMITS.comments} caracteres.`;

  return { ok: Object.keys(errors).length === 0, errors, value: { name, phone: phoneRaw, email, comments } };
}
