from __future__ import annotations

import importlib.util
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "silmo-local.py"
SPEC = importlib.util.spec_from_file_location("silmo_local", SCRIPT)
silmo_local = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(silmo_local)


class SilmoLocalServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), silmo_local.SilmoHandler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        host, port = cls.server.server_address
        cls.base_url = f"http://{host}:{port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def request(self, path):
        try:
            with urlopen(self.base_url + path, timeout=3) as response:
                return response.status, response.read()
        except HTTPError as error:
            return error.code, error.read()

    def test_server_uses_loopback_and_serves_the_app(self):
        self.assertEqual(self.server.server_address[0], "127.0.0.1")
        self.assertEqual(silmo_local.HOST, "127.0.0.1")
        status, body = self.request("/")
        self.assertEqual(status, 200)
        self.assertIn(b"SILMO", body)

    def test_internal_project_files_are_not_served(self):
        for path in (
            "/scripts/silmo-local.py",
            "/tests/test_silmo_local_server.py",
            "/package.json",
            "/.git/config",
            "/.github/workflows/silmo-checks.yml",
            "/%2e%2e/package.json",
        ):
            with self.subTest(path=path):
                status, _ = self.request(path)
                self.assertEqual(status, 403)


if __name__ == "__main__":
    unittest.main()
