"""ZeroDrop standard-library client for existing HTTPS APIs."""
import json
import re
import urllib.request
import urllib.parse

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
        if not isinstance(password, str) or len(password) > 256:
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
