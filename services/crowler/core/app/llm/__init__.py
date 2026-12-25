"""LLM factory. Default Claude API; optional local Ollama."""
from __future__ import annotations

import os

from app.llm.base import LLMProvider, LLMResult
from app.llm.guard import wrap_untrusted


def get_llm(provider: str | None = None) -> LLMProvider:
    provider = (provider or os.environ.get("MM_LLM", "claude")).lower()
    if provider == "ollama":
        from app.llm.ollama import OllamaProvider

        return OllamaProvider()
    from app.llm.claude import ClaudeProvider

    return ClaudeProvider()


__all__ = ["get_llm", "LLMProvider", "LLMResult", "wrap_untrusted"]
