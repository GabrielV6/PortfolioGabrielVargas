"""Fragmento · local admin server.

Run with abrir-panel.bat (double click). Serves the admin panel on http://127.0.0.1:8780/admin/
and the store preview on http://127.0.0.1:8780/. Saving writes data/*.json and media/ and publishes
to GitHub with the computer's own Git credentials (no token is stored in the project).

Same approach as the portfolio editor (portfolio/editor/editor.py), with:
- commits limited to the fragmento/ folder, so the portfolio is never touched;
- a revision check to avoid overwriting changes made from another window/computer;
- version history and restore (including media that was deleted later).
Only listens on localhost.
"""
import hashlib
import json
import mimetypes
import re
import secrets
import socket
import subprocess
import sys
import threading
import webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

ROOT = Path(__file__).resolve().parent.parent
PORT = 8780
MAX_JSON = 2 * 1024 * 1024
MAX_IMAGE = 10 * 1024 * 1024
MAX_VIDEO = 40 * 1024 * 1024
PUBLIC_URL = "https://gabrielv6.github.io/PortfolioGabrielVargas/fragmento/"
LOCK = threading.Lock()  # one save/restore at a time

STATUSES = {"available", "sold_out", "disabled"}
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{0,59}$")
MEDIA_PATH = re.compile(r"^media/(products|site)/[A-Za-z0-9._-]{1,120}$")
FONT = re.compile(r"^[A-Za-z0-9 ]{2,40}$")
EMAIL = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")


def configure(root=None, port=None):
    global ROOT, PORT
    if root:
        ROOT = Path(root).resolve()
    if port is not None:
        PORT = int(port)


def data_dir():
    return ROOT / "data"


# ---------------------------------------------------------------- git

def git(*args, binary=False):
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, **({} if binary else
                       {"text": True, "encoding": "utf-8", "errors": "replace"}))
    if binary:
        return r.returncode, r.stdout
    return r.returncode, (r.stdout + r.stderr).strip()


def repo_rel():
    """Path of the fragmento folder inside the git repository (e.g. 'fragmento')."""
    code, top = git("rev-parse", "--show-toplevel")
    if code != 0:
        raise RuntimeError("Esta carpeta no está dentro de un repositorio Git.")
    rel = ROOT.relative_to(Path(top).resolve()).as_posix()
    return rel if rel != "." else ""


def rel_path(p):
    rel = repo_rel()
    return f"{rel}/{p}" if rel else p


# ---------------------------------------------------------------- data

def read_files():
    return (data_dir() / "site.json").read_bytes(), (data_dir() / "products.json").read_bytes()


def revision_of(site_bytes, products_bytes):
    return hashlib.sha256(site_bytes + b"\0" + products_bytes).hexdigest()[:16]


def load():
    s, p = read_files()
    return json.loads(s), json.loads(p), revision_of(s, p)


def dump(obj):
    return (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


class Invalid(ValueError):
    pass


def text(v, label, max_len, required=False):
    if v is None:
        v = ""
    if not isinstance(v, str):
        raise Invalid(f"{label}: debe ser texto.")
    v = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", v).strip()
    if required and not v:
        raise Invalid(f"Falta {label}.")
    if len(v) > max_len:
        raise Invalid(f"{label}: máximo {max_len} caracteres.")
    return v


def url(v, label, allow_media=False):
    v = text(v, label, 500)
    if not v:
        return ""
    if allow_media and MEDIA_PATH.match(v):
        if not (ROOT / v).is_file():
            raise Invalid(f"{label}: el archivo {v} no existe.")
        return v
    if v == "assets/logo.svg" and allow_media:
        return v
    if not re.match(r"^https://[^\s\"'<>]+$", v):
        raise Invalid(f"{label}: debe ser un enlace que empiece por https://")
    return v


def public_key_check(key):
    """The site must only ever contain the public (anon/publishable) Supabase key."""
    key = text(key, "Clave pública de Supabase", 400)
    if not key:
        return ""
    if key.startswith("sb_secret_"):
        raise Invalid("Esa es la clave SECRETA de Supabase. Usa la clave pública (publishable / anon).")
    parts = key.split(".")
    if len(parts) == 3:
        import base64
        try:
            payload = json.loads(base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)))
        except Exception:
            payload = {}
        if payload.get("role") == "service_role":
            raise Invalid("Esa es la clave service_role (secreta) de Supabase. Usa la clave pública (anon).")
    if not re.match(r"^[A-Za-z0-9._-]+$", key):
        raise Invalid("La clave pública de Supabase no parece válida.")
    return key


def validate_site(s):
    if not isinstance(s, dict):
        raise Invalid("Configuración no válida.")
    b, t, c, o, be = (s.get(k) or {} for k in ("brand", "theme", "contact", "orders", "backend"))
    colors = (t.get("colors") or {})
    fonts = (t.get("fonts") or {})
    out = {
        "brand": {
            "name": text(b.get("name"), "Nombre de la marca", 60, True),
            "tagline": text(b.get("tagline"), "Frase principal", 140, True),
            "subtitle": text(b.get("subtitle"), "Subtítulo", 300),
            "about": text(b.get("about"), "Presentación", 3000),
            "logo": url(b.get("logo"), "Logo", allow_media=True),
            "showNameNextToLogo": bool(b.get("showNameNextToLogo", True)),
            "heroImage": url(b.get("heroImage"), "Imagen de portada", allow_media=True),
        },
        "theme": {"colors": {}, "fonts": {}},
        "contact": {
            "instagram": url(c.get("instagram"), "Instagram"),
            "whatsapp": text(c.get("whatsapp"), "WhatsApp comercial", 25),
            "email": text(c.get("email"), "Correo de contacto", 120),
            "city": text(c.get("city"), "Ciudad", 80),
            "deliveryInfo": text(c.get("deliveryInfo"), "Información de entrega", 400),
        },
        "categories": [],
        "orders": {
            "currency": text(o.get("currency") or "ARS", "Moneda", 3).upper(),
            "locale": text(o.get("locale") or "es-AR", "Formato regional", 10),
            "maxQtyPerItem": o.get("maxQtyPerItem", 10),
            "maxDistinctItems": o.get("maxDistinctItems", 20),
            "confirmationMessage": text(o.get("confirmationMessage"), "Mensaje de confirmación", 800, True),
            "privacyNote": text(o.get("privacyNote"), "Nota de privacidad", 400),
        },
        "backend": {
            "apiUrl": url(be.get("apiUrl"), "URL de la función de pedidos"),
            "supabaseUrl": url(be.get("supabaseUrl"), "URL de Supabase"),
            "supabaseAnonKey": public_key_check(be.get("supabaseAnonKey")),
            "turnstileSiteKey": text(be.get("turnstileSiteKey"), "Clave de Turnstile", 100),
        },
    }
    for k in ("background", "surface", "text", "muted", "primary", "accent", "highlight"):
        v = colors.get(k)
        if not isinstance(v, str) or not HEX.match(v):
            raise Invalid(f"Color «{k}» no válido (usa el selector de color).")
        out["theme"]["colors"][k] = v.lower()
    for k in ("heading", "body"):
        v = fonts.get(k)
        if not isinstance(v, str) or not FONT.match(v):
            raise Invalid("Tipografía no válida.")
        out["theme"]["fonts"][k] = v
    wa = out["contact"]["whatsapp"]
    if wa and not re.match(r"^\+?[\d\s()-]{8,25}$", wa):
        raise Invalid("WhatsApp comercial: escribe el número con código de país, por ejemplo +54 9 11 2345 6789.")
    if out["contact"]["email"] and not EMAIL.match(out["contact"]["email"]):
        raise Invalid("El correo de contacto no es válido.")
    if not re.match(r"^[A-Z]{3}$", out["orders"]["currency"]):
        raise Invalid("Moneda: usa el código de 3 letras, por ejemplo ARS.")
    if not re.match(r"^[a-z]{2}(-[A-Z]{2})?$", out["orders"]["locale"]):
        raise Invalid("Formato regional no válido (ejemplo: es-AR).")
    for k, hi in (("maxQtyPerItem", 99), ("maxDistinctItems", 50)):
        v = out["orders"][k]
        if not isinstance(v, int) or isinstance(v, bool) or not 1 <= v <= hi:
            raise Invalid(f"Configuración de pedidos: {k} debe ser un número entre 1 y {hi}.")
    if out["backend"]["turnstileSiteKey"] and not re.match(r"^[A-Za-z0-9_-]+$", out["backend"]["turnstileSiteKey"]):
        raise Invalid("Clave de Turnstile no válida.")
    cats = s.get("categories")
    if not isinstance(cats, list) or len(cats) > 40:
        raise Invalid("Categorías no válidas.")
    seen = set()
    for cat in cats:
        cid = text((cat or {}).get("id"), "Identificador de categoría", 60, True)
        if not SLUG.match(cid) or cid in seen:
            raise Invalid(f"Categoría repetida o no válida: {cid}")
        seen.add(cid)
        out["categories"].append({"id": cid, "name": text(cat.get("name"), "Nombre de categoría", 60, True)})
    return out


def validate_products(products, site):
    if not isinstance(products, list) or len(products) > 1000:
        raise Invalid("Lista de productos no válida.")
    cats = {c["id"] for c in site["categories"]}
    seen, out = set(), []
    for i, p in enumerate(products, 1):
        if not isinstance(p, dict):
            raise Invalid(f"Producto {i} no válido.")
        name = text(p.get("name"), f"Nombre del producto {i}", 120, True)
        label = f"«{name}»"
        pid = text(p.get("id"), f"Identificador de {label}", 60, True)
        if not SLUG.match(pid) or pid in seen:
            raise Invalid(f"Identificador repetido o no válido en {label}.")
        seen.add(pid)
        price = p.get("price")
        if isinstance(price, bool) or not isinstance(price, (int, float)) or not 0 <= price <= 1_000_000_000:
            raise Invalid(f"Precio no válido en {label}.")
        if isinstance(price, float) and price.is_integer():
            price = int(price)
        stock = p.get("stock")
        if stock is not None and (isinstance(stock, bool) or not isinstance(stock, int) or not 0 <= stock <= 100000):
            raise Invalid(f"Stock no válido en {label} (deja vacío si no quieres controlar stock).")
        status = p.get("status")
        if status not in STATUSES:
            raise Invalid(f"Estado no válido en {label}.")
        category = text(p.get("category"), f"Categoría de {label}", 60)
        if category and category not in cats:
            raise Invalid(f"{label} usa una categoría que ya no existe. Elige otra.")
        feats = p.get("features") or []
        if not isinstance(feats, list) or len(feats) > 30:
            raise Invalid(f"Características no válidas en {label}.")
        media = p.get("media") or []
        if not isinstance(media, list) or len(media) > 30:
            raise Invalid(f"Demasiadas fotos/videos en {label} (máximo 30).")
        clean_media = []
        for m in media:
            kind = (m or {}).get("type")
            if kind in ("image", "video"):
                src = text(m.get("src"), "Archivo", 200, True)
                if not MEDIA_PATH.match(src) or not (ROOT / src).is_file():
                    raise Invalid(f"Falta un archivo de {label}: {src}")
                item = {"type": kind, "src": src}
                if kind == "image":
                    item["alt"] = text(m.get("alt"), "Descripción de la foto", 200)
                clean_media.append(item)
            elif kind == "embed":
                clean_media.append({"type": "embed", "url": url(m.get("url"), f"Video de {label}")})
            else:
                raise Invalid(f"Elemento multimedia no válido en {label}.")
        out.append({
            "id": pid,
            "name": name,
            "category": category,
            "price": price,
            "status": status,
            "archived": bool(p.get("archived", False)),
            "stock": stock,
            "featured": bool(p.get("featured", False)),
            "description": text(p.get("description"), f"Descripción de {label}", 4000),
            "features": [f for f in (text(f, f"Característica de {label}", 200) for f in feats) if f],
            "media": clean_media,
        })
    return out


def referenced_media(site, products):
    refs = {m["src"] for p in products for m in p["media"] if "src" in m}
    for k in ("logo", "heroImage"):
        v = site["brand"].get(k)
        if v and v.startswith("media/"):
            refs.add(v)
    return refs


def cleanup_media(refs):
    removed = []
    for folder in ("products", "site"):
        d = ROOT / "media" / folder
        if not d.is_dir():
            continue
        for f in d.iterdir():
            rel = f"media/{folder}/{f.name}"
            if f.is_file() and f.name != ".gitkeep" and rel not in refs:
                f.unlink()
                removed.append(rel)
    return removed


def write_data(site, products):
    (data_dir() / "site.json").write_bytes(dump(site))
    (data_dir() / "products.json").write_bytes(dump({"version": 1, "products": products}))


def bump_version():
    v = datetime.now().strftime("%Y%m%d%H%M")
    for page in (ROOT / "index.html", ROOT / "admin" / "index.html"):
        if page.is_file():
            t = page.read_text(encoding="utf-8")
            page.write_text(re.sub(r"\?v=[0-9]+", f"?v={v}", t), encoding="utf-8", newline="\n")


# ---------------------------------------------------------------- media upload

SIGNATURES = {
    "image": [(b"\xff\xd8\xff", ".jpg"), (b"\x89PNG\r\n\x1a\n", ".png")],
    "video": [],
}


def detect(kind, data):
    if kind == "image":
        for sig, ext in SIGNATURES["image"]:
            if data.startswith(sig):
                return ext
        if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            return ".webp"
    else:
        if data[4:8] == b"ftyp":
            return ".mov" if data[8:10] == b"qt" else ".mp4"
        if data.startswith(b"\x1a\x45\xdf\xa3"):
            return ".webm"
    return None


def save_upload(kind, folder, name, data):
    if kind not in ("image", "video") or folder not in ("products", "site"):
        raise Invalid("Tipo de archivo no permitido.")
    limit = MAX_IMAGE if kind == "image" else MAX_VIDEO
    if not data or len(data) > limit:
        raise Invalid(f"El archivo supera el máximo de {limit // (1024 * 1024)} MB." if data else "Archivo vacío.")
    ext = detect(kind, data)
    if not ext:
        raise Invalid("Formato no admitido. Fotos: JPG, PNG o WEBP. Videos: MP4, MOV o WEBM.")
    base = re.sub(r"[^a-z0-9]+", "-", Path(name or kind).stem.lower()).strip("-")[:40] or kind
    target = ROOT / "media" / folder / f"{base}-{secrets.token_hex(3)}{ext}"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return f"media/{folder}/{target.name}"


# ---------------------------------------------------------------- publish

def pull():
    code, out = git("pull", "--rebase", "--autostash")
    if code != 0:
        git("rebase", "--abort")
    return code == 0, out


def commit(message):
    # cwd is the fragmento folder, so "." limits the commit to it (the portfolio is never included)
    git("add", "-A", "--", ".")
    code, out = git("commit", "-m", message, "--", ".")
    if code != 0 and "nothing to commit" not in out and "nothing added" not in out:
        raise RuntimeError("No se pudo guardar la versión (git commit):\n" + out)
    return out


def push():
    code, out = git("push")
    if code != 0:
        ok, pout = pull()  # someone else published meanwhile: integrate and retry once
        code, out2 = git("push") if ok else (1, pout)
        out = out + "\n" + out2
    return code == 0, out


def ahead_count():
    code, out = git("rev-list", "--count", "@{u}..HEAD")
    return int(out) if code == 0 and out.isdigit() else 0


def save(payload):
    site = validate_site(payload.get("site"))
    products = validate_products(payload.get("products"), site)
    base = payload.get("baseRevision")
    log = []
    with LOCK:
        if payload.get("publish", True):
            ok, out = pull()
            log.append(("Descargar cambios" if ok else "Sin conexión con GitHub") + "\n" + out)
        current = revision_of(*read_files())
        if base != current and not payload.get("force"):
            return 409, {"ok": False, "conflict": True,
                         "log": "Los datos cambiaron desde que abriste el panel (otra ventana u otro ordenador)."}
        write_data(site, products)
        removed = cleanup_media(referenced_media(site, products))
        bump_version()
        message = text(payload.get("message"), "Descripción del cambio", 120) or "Fragmento: actualización del catálogo"
        log.append(commit(message))
        if removed:
            log.append("Archivos sin usar eliminados: " + ", ".join(removed))
        published, out = (push() if payload.get("publish", True) else (False, "No publicado (guardado solo en este ordenador)."))
        log.append(out)
        return 200, {"ok": True, "published": published, "revision": revision_of(*read_files()),
                     "pending": ahead_count(), "log": "\n\n".join(log)}


def history(limit=25):
    code, out = git("log", f"-{limit}", "--date=format:%d/%m/%Y %H:%M", "--pretty=%h|%ad|%s", "--", "data")
    items = []
    for line in out.splitlines() if code == 0 else []:
        h, date, msg = line.split("|", 2)
        items.append({"hash": h, "date": date, "msg": msg})
    return items


def load_version(h):
    if not re.fullmatch(r"[0-9a-f]{7,40}", h or ""):
        raise Invalid("Versión no válida.")
    out = {}
    for name in ("site", "products"):
        code, raw = git("show", f"{h}:{rel_path('data/' + name + '.json')}", binary=True)
        if code != 0:
            raise Invalid("Esa versión no se encuentra.")
        out[name] = json.loads(raw.decode("utf-8"))
    return out["site"], out["products"].get("products", [])


def restore(h):
    site, products = load_version(h)
    # Bring back photos/videos that were deleted after that version
    for p in products:
        for m in p.get("media", []):
            src = m.get("src", "")
            if MEDIA_PATH.match(src) and not (ROOT / src).is_file():
                code, raw = git("show", f"{h}:{rel_path(src)}", binary=True)
                if code == 0:
                    (ROOT / src).parent.mkdir(parents=True, exist_ok=True)
                    (ROOT / src).write_bytes(raw)
    for k in ("logo", "heroImage"):
        src = (site.get("brand") or {}).get(k) or ""
        if MEDIA_PATH.match(src) and not (ROOT / src).is_file():
            code, raw = git("show", f"{h}:{rel_path(src)}", binary=True)
            if code == 0:
                (ROOT / src).parent.mkdir(parents=True, exist_ok=True)
                (ROOT / src).write_bytes(raw)
    return site, products


# ---------------------------------------------------------------- http

BLOCKED_DIRS = {"editor", "supabase", "tests", ".git", ".github", "__pycache__"}


class Handler(BaseHTTPRequestHandler):
    server_version = "Fragmento"

    def log_message(self, *a):
        pass

    def send(self, code, body, ctype="application/json"):
        data = body if isinstance(body, bytes) else (json.dumps(body, ensure_ascii=False) if not isinstance(body, str) else body).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype + ("; charset=utf-8" if ctype.startswith(("text/", "application/j")) else ""))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        self.end_headers()
        self.wfile.write(data)

    def host_ok(self):
        # Blocks DNS-rebinding: only the exact local addresses may talk to the API
        return self.headers.get("Host", "") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}")

    def origin_ok(self):
        return self.headers.get("Origin", "") in (f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}")

    def do_GET(self):
        if not self.host_ok():
            return self.send(403, {"ok": False, "error": "forbidden"})
        u = urlparse(self.path)
        path = unquote(u.path)
        try:
            if path == "/api/status":
                code, branch = git("rev-parse", "--abbrev-ref", "HEAD")
                _, dirty = git("status", "--porcelain", "--", ".")
                return self.send(200, {"ok": True, "local": True, "revision": revision_of(*read_files()),
                                       "branch": branch, "pending": ahead_count(), "uncommitted": bool(dirty.strip()),
                                       "publicUrl": PUBLIC_URL})
            if path == "/api/data":
                site, catalog, rev = load()
                return self.send(200, {"ok": True, "site": site, "products": catalog.get("products", []), "revision": rev})
            if path == "/api/history":
                return self.send(200, {"ok": True, "items": history()})
            if path == "/api/version":
                site, products = load_version(parse_qs(u.query).get("hash", [""])[0])
                return self.send(200, {"ok": True, "site": site, "products": products})
        except Invalid as e:
            return self.send(400, {"ok": False, "error": str(e)})
        except Exception as e:  # report to the panel
            return self.send(500, {"ok": False, "error": f"Error: {e}"})
        if path.startswith("/api/"):
            return self.send(404, {"ok": False, "error": "not found"})
        if path in ("/admin", "/admin/"):
            path = "/admin/index.html"
        if path == "/":
            path = "/index.html"
        target = (ROOT / path.lstrip("/")).resolve()
        parts = target.relative_to(ROOT).parts if ROOT in target.parents else ()
        if (not parts or parts[0] in BLOCKED_DIRS or any(p.startswith(".") for p in parts)
                or target.suffix in (".py", ".bat", ".md") or not target.is_file()):
            return self.send(404, {"ok": False, "error": "not found"})
        ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if target.suffix == ".js":
            ctype = "text/javascript"
        self.send(200, target.read_bytes(), ctype)

    def do_POST(self):
        if not self.host_ok() or not self.origin_ok():
            return self.send(403, {"ok": False, "error": "forbidden"})
        u = urlparse(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        try:
            if u.path == "/api/upload":
                q = parse_qs(u.query)
                kind = q.get("kind", ["image"])[0]
                if length > (MAX_VIDEO if kind == "video" else MAX_IMAGE):
                    return self.send(413, {"ok": False, "error": "El archivo es demasiado grande."})
                path = save_upload(kind, q.get("folder", ["products"])[0], q.get("name", [""])[0], self.rfile.read(length))
                return self.send(200, {"ok": True, "path": path})
            if length > MAX_JSON:
                return self.send(413, {"ok": False, "error": "Datos demasiado grandes."})
            body = json.loads(self.rfile.read(length) or b"{}")
            if u.path == "/api/save":
                code, res = save(body)
                return self.send(code, res)
            if u.path == "/api/restore":
                site, products = restore(body.get("hash", ""))
                code, res = save({"site": site, "products": products, "force": True,
                                  "message": f"Fragmento: restaurar versión {body['hash']}"})
                return self.send(code, res)
            if u.path == "/api/publish":
                with LOCK:
                    ok, out = push()
                return self.send(200, {"ok": ok, "published": ok, "pending": ahead_count(), "log": out})
            return self.send(404, {"ok": False, "error": "not found"})
        except Invalid as e:
            return self.send(400, {"ok": False, "error": str(e)})
        except Exception as e:
            return self.send(500, {"ok": False, "error": f"Error: {e}"})


class Server(ThreadingHTTPServer):
    # Fail if the port is taken, so two panels never write at the same time
    allow_reuse_address = False
    daemon_threads = True

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def make_server():
    return Server(("127.0.0.1", PORT), Handler)


def main():
    if "--port" in sys.argv:
        configure(port=sys.argv[sys.argv.index("--port") + 1])
    url_ = f"http://127.0.0.1:{PORT}/admin/"
    try:
        srv = make_server()
    except OSError:
        print(f"El panel ya está abierto: {url_}")
        if "--no-browser" not in sys.argv:
            webbrowser.open(url_)
        return
    print(f"Panel de Fragmento abierto en {url_}  (cierra esta ventana para salir)")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(url_)).start()
    srv.serve_forever()


if __name__ == "__main__":
    main()
