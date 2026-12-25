"""Provider-agnostic LLM interface.

HARD RULE: the LLM never does arithmetic. It receives already-computed numbers
and explains them. All grounding facts are passed in; it may only make claims
backed by a provided fact id.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class LLMResult:
    text: str
    model: str


class LLMProvider(ABC):
    name = "base"

    @abstractmethod
    def generate(self, system: str, user: str, *, max_tokens: int = 1200) -> LLMResult:
        ...
