import io
import json
import unittest
from unittest.mock import Mock
from sdk.zerodrop import ZeroDrop

class ClientTests(unittest.TestCase):
    def setUp(self):
        self.client = ZeroDrop("https://example.test")
        self.client.opener = Mock()

    def respond(self, payload):
        self.client.opener.open.return_value = io.BytesIO(payload)

    def test_password_download(self):
        self.respond(b"hello")
        self.assertEqual(self.client.download("A" * 16, 2, "password"), b"hello")
        req = self.client.opener.open.call_args.args[0]
        self.assertEqual(req.full_url, "https://example.test/api/download/" + "A" * 16 + "?index=2")
        self.assertEqual(req.get_method(), "POST")
        self.assertEqual(json.loads(req.data), {"password": "password"})

    def test_revoke_and_invalid_inputs(self):
        self.respond(b'{"ok":true}')
        self.assertEqual(self.client.revoke("A" * 16, "B" * 48), {"ok": True})
        req = self.client.opener.open.call_args.args[0]
        self.assertEqual(req.get_method(), "DELETE")
        self.assertEqual(req.get_header("Authorization"), "Bearer " + "B" * 48)
        self.client.opener.reset_mock()
        for base in ("https://example.test/path", "https://u:p@example.test", "http://example.test"):
            with self.assertRaises(ValueError):
                ZeroDrop(base)
        for code in ("", "x", "a" * 16):
            with self.assertRaises(ValueError):
                self.client.revoke(code, "B" * 48)
        self.client.opener.open.assert_not_called()

    def test_multipart_upload_and_update(self):
        self.respond(b'{"ok":true}')
        self.assertEqual(self.client.upload([("test.txt", b"hello")], password="test-pass"), {"ok": True})
        req = self.client.opener.open.call_args.args[0]
        self.assertEqual(req.get_method(), "POST")
        self.assertIn(b'filename="test.txt"\r\n', req.data)
        self.assertIn(b"hello\r\n", req.data)
        self.assertIn("multipart/form-data; boundary=", req.get_header("Content-type"))
        self.client.opener.reset_mock()
        with self.assertRaises(ValueError):
            self.client.upload([('bad"\r\nname', b"x")])
        with self.assertRaises(ValueError):
            self.client.upload([("big.bin", b"x" * (8 * 1048576 + 1))])
        self.client.opener.open.assert_not_called()
        self.respond(b'{"ok":true}')
        self.client.update("A"*16, "B"*48, "extend", 3600)
        req = self.client.opener.open.call_args.args[0]
        self.assertEqual(req.get_method(), "PATCH")
        self.assertIn(b"extend", req.data)

    def test_download_bound(self):
        self.respond(b"x" * (8 * 1048576 + 1))
        with self.assertRaises(ValueError):
            self.client.download("A" * 16)

if __name__ == "__main__":
    unittest.main()
