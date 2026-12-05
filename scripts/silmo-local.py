from __future__ import annotations

import mimetypes
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
HOST = "127.0.0.1"
PORT = int(os.environ.get("SILMO_WEB_PORT", "4173"))
BLOCKED = {
    ".git", ".github", "node_modules", "scripts", "tests", "docs",
    "research", "package.json", "package-lock.json", "pnpm-lock.yaml",
    "yarn.lock", ".gitignore", ".gitattributes"
}


class SilmoHandler(SimpleHTTPRequestHandler):
    server_version = "SILMO-local/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):
        print("[SILMO] " + (fmt % args))

    def translate_path(self, path):
        decoded = unquote(urlsplit(path).path)
        if "\\" in decoded or "\x00" in decoded:
            raise PermissionError("Ungültiger Projektpfad.")
        relative = decoded.lstrip("/") or "index.html"
        parts = Path(relative).parts
        if (not parts or any(part in ("", ".", "..") or part.startswith(".") for part in parts)
                or parts[0] in BLOCKED):
            raise PermissionError("Diese Projektdatei darf nicht ausgeliefert werden.")
        target = (ROOT / relative).resolve(strict=True)
        if not target.is_relative_to(ROOT) or not target.is_file():
            raise PermissionError("Ungültiger Projektpfad.")
        return str(target)

    def send_head(self):
        try:
            path = self.translate_path(self.path)
        except FileNotFoundError:
            self.send_error(404, "SILMO-Datei nicht gefunden.")
            return None
        except Exception as error:
            self.send_error(403, str(error))
            return None
        try:
            file = open(path, "rb")
        except OSError:
            self.send_error(404, "SILMO-Datei nicht gefunden.")
            return None
        self.send_response(200)
        content_type = mimetypes.guess_type(path)[0] or "application/octet-stream"
        if Path(path).suffix.lower() in {".js", ".mjs"}:
            content_type = "text/javascript"
        if Path(path).suffix.lower() == ".wasm":
            content_type = "application/wasm"
        if content_type.startswith(("text/", "application/json", "image/svg")):
            content_type += "; charset=utf-8"
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(os.fstat(file.fileno()).st_size))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        return file


def main():
    runtime_files = (
        ROOT / "vendor" / "three" / "three.min.js",
        ROOT / "vendor" / "three" / "STLLoader.js",
        ROOT / "vendor" / "three" / "STLExporter.js",
        ROOT / "vendor" / "occt" / "silmo-occt-worker.js",
        ROOT / "vendor" / "occt" / "occt-wasm.wasm",
    )
    missing = [str(path.relative_to(ROOT)) for path in runtime_files if not path.is_file()]
    server = ThreadingHTTPServer((HOST, PORT), SilmoHandler)
    print("SILMO – lokaler CAD-Start")
    print("=========================")
    print("Weboberfläche: http://127.0.0.1:%d/" % PORT)
    print("Nur lokaler Zugriff auf diesem Laptop.")
    print("Python-Standardbibliothek: keine Zusatzpakete, keine Downloads.")
    print("Keine Bambu-Verbindung und kein Druckdienst in SILMO.")
    if missing:
        print("HINWEIS: Die 3D-Laufzeit ist noch nicht vollständig vorhanden:")
        for item in missing:
            print("  - " + item)
        print("Die Seite kann starten, aber 3D-Ansicht/OCCT sind erst mit diesen Dateien voll funktionsfähig.")
    print("Beenden mit Ctrl+C.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\\nSILMO wird beendet.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
