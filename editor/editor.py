"""Local editor for the portfolio.

Run with editar.bat (double click). Serves a form on http://127.0.0.1:8770
that updates js/data.js and publishes to GitHub with git.
Only listens on localhost.
"""
import base64
import html
import json
import mimetypes
import re
import subprocess
import sys
import threading
import webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "js" / "data.js"
INDEX = ROOT / "index.html"
PORT = 8770
MAX_BODY = 5 * 1024 * 1024


def read_data():
    text = DATA.read_text(encoding="utf-8")
    marker = "const PORTFOLIO ="
    i = text.index(marker)
    body = text[i + len(marker):].strip().rstrip(";").strip()
    return text[:i], json.loads(body)


def write_data(header, data):
    DATA.write_text(header + "const PORTFOLIO = " + json.dumps(data, ensure_ascii=False, indent=2) + ";\n",
                    encoding="utf-8", newline="\n")


def rich(text):
    """Escape user text but allow **bold**."""
    t = html.escape((text or "").strip(), quote=False)
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)


def bi(es, en):
    es, en = rich(es), rich(en)
    if not en or en == es:
        return es
    return {"es": es, "en": en}


def month(iso):
    return datetime.strptime(iso, "%Y-%m-%d").strftime("%m/%Y")


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-") or "empresa"


def lines(s):
    return [l.strip(" -•\t") for l in (s or "").splitlines() if l.strip(" -•\t")]


def git(*args):
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, (r.stdout + r.stderr).strip()


def bump_version():
    text = INDEX.read_text(encoding="utf-8")
    v = datetime.now().strftime("%Y%m%d%H%M")
    INDEX.write_text(re.sub(r"\?v=[0-9]+", f"?v={v}", text), encoding="utf-8", newline="\n")


def save_logo(name, data_url, ctype):
    if not data_url:
        raise ValueError("No se recibió ninguna imagen.")
    ext = ".jpg" if "jpeg" in (ctype or "") else ".png"
    logo_path = ROOT / "assets" / "logos" / (slug(html.unescape(re.sub(r"<[^>]+>", "", name or "logo"))) + ext)
    logo_path.parent.mkdir(parents=True, exist_ok=True)
    logo_path.write_bytes(base64.b64decode(data_url.split(",")[-1]))
    return f"assets/logos/{logo_path.name}"


def save_photo(data_url):
    if not str(data_url).startswith("data:image/jpeg;base64,"):
        raise ValueError("La foto debe ser una imagen.")
    (ROOT / "assets" / "profile.jpg").write_bytes(base64.b64decode(data_url.split(",", 1)[1]))


def apply_new_job(f):
    header, data = read_data()
    exp, perfil = data["experiencia"], data["perfil"]
    labels = {"empresa": "Empresa", "cargo": "Puesto", "inicio": "Fecha de inicio"}
    for key, label in labels.items():
        if not (f.get(key) or "").strip():
            raise ValueError(f"Falta el campo obligatorio: {label}")

    # The current job (no end date) moves to the background
    if exp and not exp[0].get("hasta"):
        if not f.get("fin"):
            raise ValueError("Indica la fecha de fin de tu puesto actual.")
        exp[0]["hasta"] = month(f["fin"])
    for e in exp:
        e["destacado"] = False

    job = {
        "cargo": rich(f["cargo"]),
        "empresa": rich(f["empresa"]),
        "desde": month(f["inicio"]),
        "hasta": None,
        "lugar": bi(f.get("lugar_es"), f.get("lugar_en")),
        "destacado": True,
    }
    if f.get("logo_b64"):
        job["logo"] = save_logo(f["empresa"], f["logo_b64"], f.get("logo_type"))
    if (f.get("proyecto_es") or "").strip():
        job["proyecto"] = bi(f["proyecto_es"], f.get("proyecto_en"))
    es_t, en_t = lines(f.get("tareas_es")), lines(f.get("tareas_en"))
    job["tareas"] = [bi(t, en_t[i] if i < len(en_t) else "") for i, t in enumerate(es_t)]
    exp.insert(0, job)
    # The job location is also where you are now (contact section)
    if job["lugar"]:
        data.setdefault("contacto", {})["ubicacion"] = job["lugar"]

    perfil["puesto"] = rich(f["cargo"])
    perfil["empresa"] = rich(f["empresa"])
    if (f.get("ciudad") or "").strip():
        perfil["ciudad"] = rich(f["ciudad"])
    if (f.get("titulo_es") or "").strip():
        perfil["titulo"] = bi(f["titulo_es"], f.get("titulo_en"))
    if (f.get("resumen_es") or "").strip():
        perfil["resumen"] = bi(f["resumen_es"], f.get("resumen_en"))
    if (f.get("sobremi_es") or "").strip():
        perfil["sobreMi"] = bi(f["sobremi_es"], f.get("sobremi_en"))
    if (f.get("etiquetas_perfil") or "").strip():
        perfil["etiquetas"] = [rich(t) for t in f["etiquetas_perfil"].split(",") if t.strip()]

    if (f.get("proy_nombre") or "").strip():
        for p in data["proyectos"]:
            p.pop("destacado", None)
        data["proyectos"].insert(0, {
            "nombre": rich(f["proy_nombre"]),
            "empresa": rich(f["empresa"]),
            "destacado": True,
            "bandera": (f.get("proy_bandera") or "").strip().lower() or None,
            "subtitulo": bi(f.get("proy_sub_es"), f.get("proy_sub_en")),
            "descripcion": bi(f.get("proy_desc_es"), f.get("proy_desc_en")),
            "etiquetas": [rich(t) for t in (f.get("proy_tags") or "").split(",") if t.strip()],
        })

    write_data(header, data)
    update_head(perfil)
    return html.unescape(f"{f['cargo'].strip()} · {f['empresa'].strip()}")


def es_text(v):
    v = v if isinstance(v, str) else (v or {}).get("es", "")
    return html.unescape(re.sub(r"<[^>]+>", "", v))


def update_head(perfil):
    """Keep <title> and link-preview metadata (LinkedIn/WhatsApp) in sync with the current job."""
    role = " · ".join(x for x in (es_text(perfil.get("puesto")), es_text(perfil.get("empresa"))) if x)
    desc = f"Gabriel Vargas · {role} · {es_text(perfil.get('titulo'))}"
    attr = lambda s: html.escape(s, quote=True)
    text = INDEX.read_text(encoding="utf-8")
    text = re.sub(r"<title>.*?</title>", f"<title>Gabriel Vargas | {html.escape(role)}</title>", text, count=1)
    text = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + attr(desc), text, count=1)
    text = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + attr(f"Gabriel Vargas | {role}"), text, count=1)
    text = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + attr(desc), text, count=1)
    INDEX.write_text(text, encoding="utf-8", newline="\n")


def save_all(new):
    """Replace the whole content (from the "Editar todo" tab) after a basic sanity check."""
    if not isinstance(new, dict) or not isinstance(new.get("perfil"), dict):
        raise ValueError("Datos no válidos.")
    for key in ("experiencia", "proyectos"):
        if not isinstance(new.get(key), list):
            raise ValueError(f"Falta la sección {key}.")
    for e in new["experiencia"]:
        for k in ("desde", "hasta"):
            if e.get(k) and not re.fullmatch(r"\d{2}/\d{4}", e[k]):
                raise ValueError(f"Fecha no válida en experiencia ({e[k]}). Usa el formato MM/AAAA, por ejemplo 12/2026.")
    if new["perfil"].get("inicioCarrera") and not re.fullmatch(r"\d{2}/\d{4}", new["perfil"]["inicioCarrera"]):
        raise ValueError("El inicio de carrera debe tener el formato MM/AAAA.")
    header, _ = read_data()
    write_data(header, new)
    update_head(new["perfil"])


def history(limit=15):
    """Recent commits whose data.js is compatible with the current website, so they can be restored."""
    code, out = git("log", f"-{limit}", "--date=format:%d/%m/%Y %H:%M", "--pretty=%h|%ad|%s", "--", "js/data.js")
    items = []
    for line in out.splitlines() if code == 0 else []:
        h, date, msg = line.split("|", 2)
        items.append({"hash": h, "date": date, "msg": msg, "ok": load_version(h) is not None})
    return items


def load_version(h):
    if not re.fullmatch(r"[0-9a-f]{7,40}", h):
        return None
    code, text = git("show", f"{h}:js/data.js")
    try:
        marker = "const PORTFOLIO ="
        data = json.loads(text[text.index(marker) + len(marker):].strip().rstrip(";"))
        return data if all(k in data for k in ("perfil", "experiencia", "proyectos", "servicios", "contacto")) else None
    except Exception:
        return None


def restore(h):
    data = load_version(h)
    if data is None:
        raise ValueError("Esa versión no se puede restaurar (es de antes del editor).")
    header, _ = read_data()
    write_data(header, data)
    update_head(data["perfil"])


def publish(message):
    bump_version()
    log = []
    for step in (("pull", "--rebase", "--autostash"), ("add", "-A"), ("commit", "-m", message), ("push",)):
        code, out = git(*step)
        log.append(f"$ git {' '.join(step)}\n{out}")
        if code != 0 and not (step[0] == "commit" and "nothing to commit" in out):
            return False, "\n\n".join(log)
    return True, "\n\n".join(log)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body, ctype="application/json"):
        data = body if isinstance(body, bytes) else body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype + ("; charset=utf-8" if ctype.startswith(("text/", "application/j")) else ""))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = unquote(urlparse(self.path).path)
        if path == "/api/data":
            return self.send(200, json.dumps(read_data()[1], ensure_ascii=False))
        if path == "/api/history":
            return self.send(200, json.dumps(history(), ensure_ascii=False))
        if path in ("/", "/index.html"):
            # The real website plus the edit-mode layer
            page = INDEX.read_text(encoding="utf-8")
            page = page.replace("</head>", '  <link rel="stylesheet" href="/editor/inline.css" />\n</head>', 1)
            page = page.replace("</body>", '  <script src="/editor/inline.js"></script>\n</body>', 1)
            return self.send(200, page, "text/html")
        # Static files of the website (never .git or the editor's Python code)
        target = (ROOT / path.lstrip("/")).resolve()
        if ROOT not in target.parents or ".git" in target.parts or target.suffix == ".py" or not target.is_file():
            return self.send(404, '{"error":"not found"}')
        ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        self.send(200, target.read_bytes(), ctype)

    def do_POST(self):
        # Only accept requests coming from this editor page
        origin = self.headers.get("Origin", "")
        if origin not in (f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}"):
            return self.send(403, '{"ok":false,"log":"forbidden"}')
        length = int(self.headers.get("Content-Length", 0))
        if length > MAX_BODY:
            return self.send(413, '{"ok":false,"log":"Archivo demasiado grande"}')
        if self.path not in ("/api/new-job", "/api/save", "/api/restore", "/api/upload"):
            return self.send(404, '{"error":"not found"}')
        try:
            f = json.loads(self.rfile.read(length) or b"{}")
            if self.path == "/api/upload":
                # Company logo chosen in the page: stored now, published with the next save
                return self.send(200, json.dumps({"ok": True, "path": save_logo(f.get("name"), f.get("data"), f.get("type"))}))
            if self.path == "/api/restore":
                restore(f.get("hash", ""))
                msg = f"Restaurar versión {f['hash']}"
            elif self.path == "/api/save":
                save_all(f.get("data"))
                if f.get("photo"):
                    save_photo(f["photo"])
                title, msg = None, "Actualización de contenido del portfolio"
            else:
                title = apply_new_job(f)
                msg = f"Nuevo puesto: {title}"
            if f.get("no_push"):
                ok, log = True, "Guardado en tu ordenador (sin publicar). Usa publicar.bat cuando quieras subirlo."
            else:
                ok, log = publish(msg)
            self.send(200, json.dumps({"ok": ok, "log": log}, ensure_ascii=False))
        except Exception as e:  # report any problem back to the form
            self.send(400, json.dumps({"ok": False, "log": f"Error: {e}"}, ensure_ascii=False))


class Server(ThreadingHTTPServer):
    # Fail if the port is taken, so two editors never run (and write) at the same time
    allow_reuse_address = False

    def server_bind(self):
        import socket
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def main():
    global PORT
    if "--port" in sys.argv:
        PORT = int(sys.argv[sys.argv.index("--port") + 1])
    url = f"http://127.0.0.1:{PORT}/"
    try:
        srv = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        print(f"El editor ya está abierto: {url}")
        if "--no-browser" not in sys.argv:
            webbrowser.open(url)
        return
    print(f"Editor abierto en {url}  (cierra esta ventana para salir)")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    srv.serve_forever()


if __name__ == "__main__":
    main()
