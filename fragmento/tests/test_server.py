"""Functional and security tests for the local admin server.

Run from the fragmento folder:  python -m unittest discover -s tests -v
Each test works on a throwaway copy of the project inside a temporary git repository
with a local bare "GitHub" remote, so nothing real is modified or pushed.
"""
import base64
import http.client
import json
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT / "editor"))
import server  # noqa: E402

PNG = b"\x89PNG\r\n\x1a\n" + b"\0" * 64
MP4 = b"\0\0\0\x18ftypmp42" + b"\0" * 64


def run(cwd, *args):
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stdout + r.stderr)
    return r.stdout.strip()


class EditorTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.remote = self.tmp / "remote.git"
        run(self.tmp, "init", "--bare", "-b", "main", str(self.remote))
        self.repo = self.tmp / "repo"
        run(self.tmp, "clone", str(self.remote), str(self.repo))
        for k, v in (("user.name", "Test"), ("user.email", "t@example.com")):
            run(self.repo, "config", k, v)
        (self.repo / "index.html").write_text("portfolio", encoding="utf-8")
        shutil.copytree(PROJECT, self.repo / "fragmento",
                        ignore=shutil.ignore_patterns("__pycache__", "tests", ".git", "media"))
        run(self.repo, "add", "-A")
        run(self.repo, "commit", "-m", "init")
        run(self.repo, "push", "-u", "origin", "main")
        server.configure(root=self.repo / "fragmento", port=0)
        self.srv = server.make_server()
        server.configure(port=self.srv.server_address[1])
        self.port = server.PORT
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        shutil.rmtree(self.tmp, ignore_errors=True)

    # -------------------------------------------------- helpers
    def req(self, method, path, body=None, origin=True, host=None, ctype="application/json"):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=30)
        headers = {"Host": host or f"127.0.0.1:{self.port}"}
        if origin:
            headers["Origin"] = f"http://127.0.0.1:{self.port}"
        if body is not None:
            if not isinstance(body, bytes):
                body = json.dumps(body).encode()
            headers["Content-Type"] = ctype
        c.request(method, path, body=body, headers=headers)
        r = c.getresponse()
        raw = r.read()
        c.close()
        try:
            return r.status, json.loads(raw)
        except ValueError:
            return r.status, raw

    def data(self):
        return self.req("GET", "/api/data")[1]

    def save(self, site, products, rev, **extra):
        return self.req("POST", "/api/save", {"site": site, "products": products, "baseRevision": rev, **extra})

    def remote_files(self):
        return run(self.tmp, "--git-dir", str(self.remote), "ls-tree", "-r", "--name-only", "main").splitlines()

    # -------------------------------------------------- tests
    def test_save_publishes_only_fragmento_folder(self):
        d = self.data()
        (self.repo / "index.html").write_text("portfolio edited, not published", encoding="utf-8")
        products = d["products"]
        products[0]["price"] = 12345
        products[0]["status"] = "available"
        code, res = self.save(d["site"], products, d["revision"])
        self.assertEqual(code, 200, res)
        self.assertTrue(res["published"], res["log"])
        self.assertEqual(res["pending"], 0)
        published = json.loads(run(self.tmp, "--git-dir", str(self.remote), "show", "main:fragmento/data/products.json"))
        self.assertEqual(published["products"][0]["price"], 12345)
        # The portfolio change was left untouched and unpublished
        self.assertEqual(run(self.tmp, "--git-dir", str(self.remote), "show", "main:index.html"), "portfolio")
        self.assertIn("index.html", run(self.repo, "status", "--porcelain"))

    def test_conflict_detection_and_force(self):
        d = self.data()
        site = d["site"]
        site["brand"]["name"] = "Otra"
        code, res = self.save(site, d["products"], "stale-revision")
        self.assertEqual(code, 409)
        self.assertTrue(res["conflict"])
        code, res = self.save(site, d["products"], "stale-revision", force=True)
        self.assertEqual(code, 200, res)

    def test_integrates_changes_pushed_from_another_computer(self):
        other = self.tmp / "other"
        run(self.tmp, "clone", str(self.remote), str(other))
        for k, v in (("user.name", "Other"), ("user.email", "o@example.com")):
            run(other, "config", k, v)
        (other / "README.txt").write_text("from another computer", encoding="utf-8")
        run(other, "add", "-A"); run(other, "commit", "-m", "other"); run(other, "push")
        d = self.data()
        d["products"][0]["name"] = "Taza nueva"
        code, res = self.save(d["site"], d["products"], d["revision"])
        self.assertEqual(code, 200, res)
        self.assertTrue(res["published"], res["log"])
        self.assertIn("README.txt", self.remote_files())

    def test_rejects_requests_from_other_sites(self):
        d = self.data()
        self.assertEqual(self.req("POST", "/api/save", {"site": d["site"]}, origin=False)[0], 403)
        self.assertEqual(self.req("GET", "/api/data", host="evil.example:80")[0], 403)  # DNS rebinding
        c = http.client.HTTPConnection("127.0.0.1", self.port)
        c.request("POST", "/api/save", body=b"{}", headers={"Origin": "https://evil.example", "Content-Type": "application/json"})
        self.assertEqual(c.getresponse().status, 403)

    def test_static_files_never_expose_code_or_git(self):
        for path in ("/editor/server.py", "/supabase/config.toml", "/../index.html", "/.git/config", "/abrir-panel.bat", "/README.md"):
            self.assertEqual(self.req("GET", path)[0], 404, path)
        self.assertEqual(self.req("GET", "/")[0], 200)
        self.assertEqual(self.req("GET", "/admin/")[0], 200)

    def test_validation(self):
        d = self.data()
        site, products, rev = d["site"], d["products"], d["revision"]

        def bad(mutate, expected):
            s, p = json.loads(json.dumps(site)), json.loads(json.dumps(products))
            mutate(s, p)
            code, res = self.save(s, p, rev)
            self.assertEqual(code, 400, res)
            self.assertIn(expected, res["error"])

        payload = base64.urlsafe_b64encode(json.dumps({"role": "service_role"}).encode()).decode().rstrip("=")
        bad(lambda s, p: s["backend"].update(supabaseAnonKey=f"eyJhbGciOiJIUzI1NiJ9.{payload}.sig"), "service_role")
        bad(lambda s, p: s["backend"].update(supabaseAnonKey="sb_secret_abc"), "SECRETA")
        bad(lambda s, p: s["theme"]["colors"].update(primary="red;}"), "Color")
        bad(lambda s, p: s["contact"].update(instagram="javascript:alert(1)"), "https://")
        bad(lambda s, p: p[0].update(price=-1), "Precio")
        bad(lambda s, p: p[0].update(status="gratis"), "Estado")
        bad(lambda s, p: p[0].update(media=[{"type": "image", "src": "media/products/../../editor/server.py"}]), "archivo")
        bad(lambda s, p: p[0].update(media=[{"type": "embed", "url": "javascript:alert(1)"}]), "https://")
        bad(lambda s, p: p.append(dict(p[0])), "repetido")
        bad(lambda s, p: p[0].update(category="no-existe"), "categoría")

    def test_upload_media_cleanup_history_and_restore(self):
        self.assertEqual(self.req("POST", "/api/upload?kind=image&name=x", b"<html>not an image</html>", ctype="image/png")[0], 400)
        self.assertEqual(self.req("POST", "/api/upload?kind=image&folder=../../x&name=x", PNG, ctype="image/png")[0], 400)
        code, up = self.req("POST", "/api/upload?kind=image&folder=products&name=Taza%20Linda", PNG, ctype="image/png")
        self.assertEqual(code, 200, up)
        self.assertRegex(up["path"], r"^media/products/taza-linda-[0-9a-f]{6}\.png$")
        code, vid = self.req("POST", "/api/upload?kind=video&folder=products&name=v", MP4, ctype="video/mp4")
        self.assertEqual(code, 200, vid)
        _, orphan = self.req("POST", "/api/upload?kind=image&folder=products&name=orphan", PNG, ctype="image/png")

        d = self.data()
        d["products"][0]["media"] = [{"type": "image", "src": up["path"], "alt": ""}, {"type": "video", "src": vid["path"]}]
        code, res = self.save(d["site"], d["products"], d["revision"])
        self.assertEqual(code, 200, res)
        root = self.repo / "fragmento"
        self.assertTrue((root / up["path"]).is_file())
        self.assertFalse((root / orphan["path"]).exists(), "unused uploads are removed")
        with_photo = self.req("GET", "/api/history")[1]["items"][0]["hash"]

        d = self.data()
        d["products"][0]["media"] = []
        code, res = self.save(d["site"], d["products"], d["revision"])
        self.assertEqual(code, 200, res)
        self.assertFalse((root / up["path"]).exists())

        code, res = self.req("POST", "/api/restore", {"hash": with_photo})
        self.assertEqual(code, 200, res)
        self.assertTrue((root / up["path"]).is_file(), "restore brings deleted photos back")
        self.assertEqual(self.data()["products"][0]["media"][0]["src"], up["path"])
        self.assertIn(f"fragmento/{up['path']}", self.remote_files())
        self.assertEqual(self.req("POST", "/api/restore", {"hash": "--help"})[0], 400)


if __name__ == "__main__":
    unittest.main()
