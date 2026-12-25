"""Optional local model via Ollama on the ROG (nothing leaves the machine)."""
from __future__ import annotations

import os

import httpx

from app.llm.base import LLMProvider, LLMResult

OLLAMA_URL = os.environ.get("MM_OLLAMA_URL", "http://127.0.0.1:11434/api/chat")
DEFAULT_MODEL = os.environ.get("MM_OLLAMA_MODEL", "llama3.1")


class OllamaProvider(LLMProvider):
    name = "ollama"

    def __init__(self, model: str | None = None) -> None:
        self.model = model or DEFAULT_MODEL

    def generate(self, system: str, user: str, *, max_tokens: int = 1200) -> LLMResult:
        payload = {
            "model": self.model,
            "stream": False,
            "options": {"num_predict": max_tokens},
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
        }
        with httpx.Client(timeout=120.0) as client:
            resp = client.post(OLLAMA_URL, json=payload)
            resp.raise_for_status()
            data = resp.json()
        return LLMResult(text=data["message"]["content"], model=self.model)
