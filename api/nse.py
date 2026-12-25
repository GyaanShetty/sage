"""The stock crawler, running inside SAGE's own Vercel project.

Vercel turns a Python file in this folder into a function. This one puts the
crawler (services/crowler/core) at /api/nse, where core/crowler/client.ts looks
for it. Where it keeps its file, and who may ask, is app/hosted.py's business.
"""
import sys
from pathlib import Path

# Ahead of everything else: SAGE's own pages live in a folder called app too.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services" / "crowler" / "core"))

from fastapi import FastAPI  # noqa: E402

from app.main import app as crawler  # noqa: E402

app = FastAPI(openapi_url=None)


@app.get("/api/nse/selftest")
def selftest():
    """TEMPORARY, previews only: one collection and one read on Vercel itself."""
    import os
    import time

    from fastapi.responses import JSONResponse
    from starlette.testclient import TestClient

    from app import hosted

    if os.environ.get("VERCEL_ENV") != "preview":
        return JSONResponse({}, status_code=404)
    c, out = TestClient(app), {"python": sys.version.split()[0], "region": os.environ.get("VERCEL_REGION"),
                               "live_host": os.environ.get("VERCEL_PROJECT_PRODUCTION_URL")}
    ok = {"authorization": f"Bearer {hosted.token()}"}
    for name, method, path in [("refresh", "POST", "/market/refresh"), ("pulse", "GET", "/market/pulse"),
                               ("movers", "GET", "/markets/movers?limit=2"), ("news", "GET", "/news?limit=2"),
                               ("sources", "GET", "/sources"), ("no_token", "GET", "/market/pulse")]:
        t = time.time()
        r = c.request(method, f"/api/nse{path}", headers={} if name == "no_token" else ok)
        out[name] = {"status": r.status_code, "s": round(time.time() - t, 2), "body": r.json()}
    k = hosted._keeper
    out["saved"] = k and k._have
    return out


app.mount("/api/nse", crawler)
