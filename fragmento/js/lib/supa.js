// Minimal Supabase client for the admin panel (Auth + REST), no external dependencies.
// Only the public (anon/publishable) key is used here; access to data is enforced by
// Row Level Security: only users listed in public.admins can read or update orders.
const STORE_KEY = "fragmento-admin-session";

export function createSupa({ url, key }) {
  const base = String(url || "").replace(/\/+$/, "");
  let session = null;
  try { session = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch { session = null; }

  const save = (s) => {
    session = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Date.now() + (s.expires_in || 3600) * 1000, email: s.user?.email || session?.email } : null;
    if (session) localStorage.setItem(STORE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORE_KEY);
  };

  async function auth(grant, body) {
    const r = await fetch(`${base}/auth/v1/token?grant_type=${grant}`, {
      method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = data.error_description || data.msg || data.message || "";
      throw new Error(/invalid/i.test(msg) ? "Email o contraseña incorrectos." : msg || "No se pudo iniciar sesión.");
    }
    save(data);
  }

  async function token() {
    if (!session) throw Object.assign(new Error("Iniciá sesión."), { auth: true });
    if (Date.now() > session.expires_at - 60_000) {
      try { await auth("refresh_token", { refresh_token: session.refresh_token }); }
      catch { save(null); throw Object.assign(new Error("La sesión expiró. Volvé a iniciar sesión."), { auth: true }); }
    }
    return session.access_token;
  }

  async function rest(path, { method = "GET", body, prefer } = {}) {
    const headers = { apikey: key, Authorization: `Bearer ${await token()}` };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (prefer) headers.Prefer = prefer;
    const r = await fetch(`${base}/rest/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 401) { save(null); throw Object.assign(new Error("La sesión expiró. Volvé a iniciar sesión."), { auth: true }); }
    if (!r.ok) throw new Error(`Error ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r.status === 204 ? null : r.json();
  }

  return {
    get user() { return session ? { email: session.email } : null; },
    signIn: (email, password) => auth("password", { email, password }),
    async signOut() {
      try { await fetch(`${base}/auth/v1/logout`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${session?.access_token}` } }); } catch { /* offline */ }
      save(null);
    },
    rest,
  };
}
