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
app.mount("/api/nse", crawler)
