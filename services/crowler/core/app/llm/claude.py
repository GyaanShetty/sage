"""Claude API provider (default). API key from the OS keychain, never a file.

Store it with:
    keyring.set_password("market-mentor", "anthropic_api_key", "<key>")

Only the minimum data needed leaves the machine (the grounded review context),
and only when a review is explicitly requested.
"""
from __future__ import annotations

import os

import httpx

from app.llm.base import LLMProvider, LLMResult

ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
DEFAULT_MODEL = os.environ.get("MM_CLAUDE_MODEL", "claude-sonnet-5-5")
KEYRING_SERVICE = "market-mentor"


class ClaudeProvider(LLMProvider):
    name = "claude"

    def __init__(self, model: str | None = None) -> None:
        self.model = model or DEFAULT_MODEL

    def _key(self) -> str:
        import keyring

        key = keyring.get_password(KEYRING_SERVICE, "anthropic_api_key")
        if not key:
            raise RuntimeError(
                "No Anthropic API key in keychain. Store it with "
                "keyring.set_password('market-mentor', 'anthropic_api_key', ...)."
            )
        return key

    def generate(self, system: str, user: str, *, max_tokens: int = 1200) -> LLMResult:
        headers = {
            "x-api-key": self._key(),
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        }
        payload = {
            "model": self.model,
            "max_tokens": max_tokens,
            "system": system,
            "messages": [{"role": "user", "content": user}],
        }
        with httpx.Client(timeout=60.0) as client:
            resp = client.post(ANTHROPIC_URL, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
        text = "".join(
            block.get("text", "")
            for block in data.get("content", [])
            if block.get("type") == "text"
        )
        return LLMResult(text=text, model=self.model)
