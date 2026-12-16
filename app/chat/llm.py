"""Тонкие клиенты LLM поверх HTTP (httpx), без SDK.

Два провайдера:
- AnthropicClient — Anthropic Messages API (Claude);
- OpenAIClient — любой OpenAI-совместимый Chat Completions API (например, Qwen через провайдера).

Внутри приложения диалог хранится в нейтральном виде:
  {"role": "user" | "assistant", "content": str, "tool_calls": [{"id", "name", "arguments"}]?}
  {"role": "tool", "tool_call_id": str, "name": str, "content": str}
Клиенты сами переводят его в формат своего API.
"""
import json
from dataclasses import dataclass, field
from typing import Protocol

import httpx


class LLMError(Exception):
    """Любая ошибка обращения к LLM. Текст безопасен для логов (без ключей и содержимого диалога)."""


@dataclass
class ToolCall:
    id: str
    name: str
    arguments: dict


@dataclass
class Turn:
    text: str
    tool_calls: list[ToolCall] = field(default_factory=list)


class LLMClient(Protocol):
    def complete(self, system: str, messages: list[dict], tools: list[dict]) -> Turn: ...


def _post(http: httpx.Client, url: str, headers: dict, payload: dict, provider: str) -> dict:
    try:
        r = http.post(url, json=payload, headers=headers)
    except httpx.HTTPError as e:
        raise LLMError(f"{provider}: сетевая ошибка ({type(e).__name__})") from e
    if r.status_code >= 400:
        raise LLMError(f"{provider}: HTTP {r.status_code}")
    try:
        return r.json()
    except ValueError as e:
        raise LLMError(f"{provider}: ответ не JSON") from e


class AnthropicClient:
    def __init__(
        self,
        api_key: str,
        model: str,
        base_url: str = "https://api.anthropic.com",
        timeout: float = 20.0,
        max_tokens: int = 700,
        http: httpx.Client | None = None,
    ) -> None:
        self._key = api_key
        self._model = model
        self._base = base_url.rstrip("/")
        self._max_tokens = max_tokens
        self._http = http or httpx.Client(timeout=timeout)

    @staticmethod
    def _convert(messages: list[dict]) -> list[dict]:
        out: list[dict] = []
        pending_results: list[dict] = []

        def flush() -> None:
            if pending_results:
                out.append({"role": "user", "content": list(pending_results)})
                pending_results.clear()

        for m in messages:
            if m["role"] == "tool":
                pending_results.append(
                    {"type": "tool_result", "tool_use_id": m["tool_call_id"], "content": m["content"]}
                )
                continue
            flush()
            if m["role"] == "assistant" and m.get("tool_calls"):
                blocks: list[dict] = []
                if m.get("content"):
                    blocks.append({"type": "text", "text": m["content"]})
                for c in m["tool_calls"]:
                    blocks.append({"type": "tool_use", "id": c["id"], "name": c["name"], "input": c["arguments"]})
                out.append({"role": "assistant", "content": blocks})
            else:
                out.append({"role": m["role"], "content": m["content"]})
        flush()
        return out

    def complete(self, system: str, messages: list[dict], tools: list[dict]) -> Turn:
        payload = {
            "model": self._model,
            "max_tokens": self._max_tokens,
            "system": system,
            "messages": self._convert(messages),
            "tools": [
                {"name": t["name"], "description": t["description"], "input_schema": t["parameters"]} for t in tools
            ],
        }
        headers = {"x-api-key": self._key, "anthropic-version": "2023-06-01", "content-type": "application/json"}
        data = _post(self._http, f"{self._base}/v1/messages", headers, payload, "Anthropic")
        blocks = data.get("content") or []
        text = "".join(b.get("text", "") for b in blocks if b.get("type") == "text")
        calls = [
            ToolCall(id=b["id"], name=b["name"], arguments=b.get("input") or {})
            for b in blocks
            if b.get("type") == "tool_use"
        ]
        return Turn(text=text, tool_calls=calls)


class OpenAIClient:
    def __init__(
        self,
        api_key: str,
        model: str,
        base_url: str,
        timeout: float = 20.0,
        max_tokens: int = 700,
        http: httpx.Client | None = None,
    ) -> None:
        self._key = api_key
        self._model = model
        self._base = base_url.rstrip("/")
        self._max_tokens = max_tokens
        self._http = http or httpx.Client(timeout=timeout)

    @staticmethod
    def _convert(system: str, messages: list[dict]) -> list[dict]:
        out: list[dict] = [{"role": "system", "content": system}]
        for m in messages:
            if m["role"] == "tool":
                out.append({"role": "tool", "tool_call_id": m["tool_call_id"], "content": m["content"]})
            elif m["role"] == "assistant" and m.get("tool_calls"):
                out.append(
                    {
                        "role": "assistant",
                        "content": m.get("content") or None,
                        "tool_calls": [
                            {
                                "id": c["id"],
                                "type": "function",
                                "function": {"name": c["name"], "arguments": json.dumps(c["arguments"], ensure_ascii=False)},
                            }
                            for c in m["tool_calls"]
                        ],
                    }
                )
            else:
                out.append({"role": m["role"], "content": m["content"]})
        return out

    def complete(self, system: str, messages: list[dict], tools: list[dict]) -> Turn:
        payload = {
            "model": self._model,
            "max_tokens": self._max_tokens,
            "temperature": 0.2,
            "messages": self._convert(system, messages),
            "tools": [
                {"type": "function", "function": {"name": t["name"], "description": t["description"], "parameters": t["parameters"]}}
                for t in tools
            ],
        }
        headers = {"Authorization": f"Bearer {self._key}", "Content-Type": "application/json"}
        data = _post(self._http, f"{self._base}/chat/completions", headers, payload, "OpenAI-compatible")
        try:
            msg = data["choices"][0]["message"]
        except (KeyError, IndexError, TypeError) as e:
            raise LLMError("OpenAI-compatible: неожиданный формат ответа") from e
        calls: list[ToolCall] = []
        for c in msg.get("tool_calls") or []:
            raw = (c.get("function") or {}).get("arguments") or "{}"
            try:
                args = json.loads(raw)
            except ValueError:
                args = {}
            calls.append(ToolCall(id=c.get("id") or "", name=(c.get("function") or {}).get("name", ""), arguments=args if isinstance(args, dict) else {}))
        return Turn(text=msg.get("content") or "", tool_calls=calls)
