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
        if u.scheme != "https" or not u.hostname or u.username or u.password or u.query or u.fragment:
            raise ValueError("HTTPS origin required")
        self.base = base.rstrip("/")
        self.opener = urllib.request.build_opener(NoRedirect())
    def _get(self, path, token=None):
        headers = {"Accept": "application/json"}
        if token:
            if not re.fullmatch("[A-F0-9]{48}", token):
                raise ValueError("Invalid management token")
            headers["Authorization"] = "Bearer " + token
        with self.opener.open(urllib.request.Request(self.base + path, headers=headers), timeout=15) as r:
            data = r.read(1048577)
            if len(data) > 1048576:
                raise ValueError("Response too large")
            return json.loads(data)
    def status(self): return self._get("/api/status")
    def quota(self): return self._get("/api/quota")
    def operations(self): return self._get("/api/operations")
    def provider(self): return self._get("/api/provider")
    def metadata(self, code):
        if not re.fullmatch("[A-F0-9]{16}", code): raise ValueError("Invalid code")
        return self._get("/api/metadata/" + code)
    def manage(self, code, token):
        if not re.fullmatch("[A-F0-9]{16}", code): raise ValueError("Invalid code")
        return self._get("/api/transfer/" + code, token)
