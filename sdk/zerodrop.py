"""ZeroDrop standard-library client for existing HTTPS APIs."""
import json
import re
import urllib.request
import urllib.parse
import secrets

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

class ZeroDrop:
    def __init__(self, base="https://tempdrop.om-khalane-dev.workers.dev"):
        u = urllib.parse.urlsplit(base)
        if u.scheme != "https" or not u.hostname or u.username or u.password or u.query or u.fragment or u.path not in ("", "/"):
            raise ValueError("HTTPS origin required")
        self.base = base.rstrip("/")
        self.opener = urllib.request.build_opener(NoRedirect())
    def _get(self, path, token=None, *, method="GET", body=None, content_type=None, raw=False):
        if not path.startswith("/api/") or "\\" in path or "#" in path or any(p in (".", "..") for p in path.split("?")[0].split("/")):
            raise ValueError("Invalid API path")
        headers = {"Accept": "application/octet-stream" if raw else "application/json"}
        if content_type:
            headers["Content-Type"] = content_type
        if token:
            if not re.fullmatch("[A-F0-9]{48}", token):
                raise ValueError("Invalid management token")
            headers["Authorization"] = "Bearer " + token
        with self.opener.open(urllib.request.Request(self.base + path, headers=headers, method=method, data=body), timeout=15) as r:
            limit = 8 * 1048576 if raw else 1048576
            data = r.read(limit + 1)
            if len(data) > limit:
                raise ValueError("Response too large")
            return data if raw else json.loads(data)
    def status(self): return self._get("/api/status")
    def quota(self): return self._get("/api/quota")
    def operations(self): return self._get("/api/operations")
    def provider(self): return self._get("/api/provider")
    def metadata(self, code, password=""):
        if not re.fullmatch("[A-F0-9]{16}", code): raise ValueError("Invalid code")
        return self._unlock("/api/metadata/" + code, password)
    def manage(self, code, token):
        if not re.fullmatch("[A-F0-9]{16}", code): raise ValueError("Invalid code")
        return self._get("/api/transfer/" + code, token)

    def _unlock(self, path, password="", raw=False):
        if not isinstance(password, str) or len(password) > 128:
            raise ValueError("Invalid password")
        if password:
            return self._get(path, method="POST", body=json.dumps({"password": password}).encode("utf-8"), content_type="application/json", raw=raw)
        return self._get(path, raw=raw)
    def download(self, code, index=0, password=""):
        if not re.fullmatch("[A-F0-9]{16}", code) or type(index) is not int or not 0 <= index < 10:
            raise ValueError("Invalid code or index")
        return self._unlock("/api/download/" + code + "?index=" + str(index), password, raw=True)
    def revoke(self, code, token):
        if not re.fullmatch("[A-F0-9]{16}", code) or not re.fullmatch("[A-F0-9]{48}", token):
            raise ValueError("Invalid code or token")
        return self._get("/api/transfer/" + code, token, method="DELETE")
    def security(self): return self._get("/api/security")
    def health(self): return self._get("/api/health")

    @staticmethod
    def _multipart(fields, files=()):
        boundary = "zerodrop-" + secrets.token_hex(24)
        parts = []
        for key, value in fields.items():
            if not re.fullmatch("[A-Za-z][A-Za-z0-9]*", key):
                raise ValueError("Invalid field")
            parts.append(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + key + "\"\r\n\r\n").encode("ascii") + value.encode("utf-8") + b"\r\n")
        for name, data in files:
            if not re.fullmatch(r"[A-Za-z0-9_. -]{1,180}", name) or name in (".", ".."):
                raise ValueError("Use a safe ASCII filename")
            parts.append(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"" + name + "\"\r\nContent-Type: application/octet-stream\r\n\r\n").encode("ascii") + data + b"\r\n")
        parts.append(("--" + boundary + "--\r\n").encode("ascii"))
        return b"".join(parts), "multipart/form-data; boundary=" + boundary

    def upload(self, files, *, password="", expiration=3600, max_downloads=0, title=""):
        """Upload (filename, bytes) pairs. A configured Turnstile gate may reject creation."""
        if not isinstance(files, (list, tuple)) or not 1 <= len(files) <= 10:
            raise ValueError("Choose 1–10 files")
        if any(not isinstance(f, (list, tuple)) or len(f) != 2 or not isinstance(f[0], str) or not isinstance(f[1], bytes) or not f[1] for f in files):
            raise ValueError("Expected nonempty filename/bytes pairs")
        if sum(len(f[1]) for f in files) > 8 * 1048576:
            raise ValueError("Upload exceeds 8 MiB")
        if not isinstance(password, str) or (password and not 8 <= len(password) <= 128):
            raise ValueError("Invalid password")
        if expiration not in (300, 600, 1800, 3600, 43200, 86400) or max_downloads not in (0, 1, 3, 5, 10) or not isinstance(title, str) or len(title) > 80:
            raise ValueError("Invalid transfer options")
        body, content_type = self._multipart({"password": password, "expiration": str(expiration), "maxDownloads": str(max_downloads), "title": title}, files)
        return self._get("/api/upload", method="POST", body=body, content_type=content_type)

    def update(self, code, token, operation, value):
        if not re.fullmatch("[A-F0-9]{16}", code) or not re.fullmatch("[A-F0-9]{48}", token):
            raise ValueError("Invalid code or token")
        if operation not in ("extend", "password") or not isinstance(value, (str, int)) or len(str(value)) > 128:
            raise ValueError("Invalid update")
        body, content_type = self._multipart({"operation": operation, "value": str(value)})
        return self._get("/api/transfer/" + code, token, method="PATCH", body=body, content_type=content_type)
