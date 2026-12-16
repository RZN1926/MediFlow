import json

import httpx
import pytest

from app.chat.llm import AnthropicClient, LLMError, OpenAIClient, ToolCall, Turn
from app.chat.service import SYSTEM_PROMPT
from app.config import get_settings
from app.routers.chat import get_llm_client
from tests.test_api import mk_med, mk_pharm, set_av


class FakeLLM:
    """Скриптованный клиент: отдаёт заранее заданные ответы и запоминает, что ему прислали."""

    def __init__(self, turns):
        self.turns = list(turns)
        self.calls = []

    def complete(self, system, messages, tools):
        self.calls.append({"system": system, "messages": [dict(m) for m in messages], "tools": tools})
        return self.turns.pop(0)


@pytest.fixture()
def fake_llm(client):
    from app.main import app

    holder = {}

    def install(turns):
        holder["llm"] = FakeLLM(turns)
        app.dependency_overrides[get_llm_client] = lambda: holder["llm"]
        return holder["llm"]

    yield install
    app.dependency_overrides.pop(get_llm_client, None)


def ask(client, text="привет", history=None):
    msgs = (history or []) + [{"role": "user", "content": text}]
    return client.post("/api/chat", json={"messages": msgs})


# --- включение / выключение ---
def test_disabled_without_key(client):
    assert client.get("/api/chat/status").json() == {"enabled": False}
    assert ask(client).status_code == 503


def test_status_enabled(client, fake_llm):
    fake_llm([])
    assert client.get("/api/chat/status").json() == {"enabled": True}


# --- валидация ---
def test_validation(client, fake_llm):
    fake_llm([Turn("ок")])
    assert client.post("/api/chat", json={"messages": []}).status_code == 422
    assert client.post("/api/chat", json={"messages": [{"role": "user", "content": ""}]}).status_code == 422
    assert client.post("/api/chat", json={"messages": [{"role": "user", "content": "x" * 1001}]}).status_code == 422
    assert client.post("/api/chat", json={"messages": [{"role": "system", "content": "x"}]}).status_code == 422
    last_assistant = {"messages": [{"role": "user", "content": "а"}, {"role": "assistant", "content": "б"}]}
    assert client.post("/api/chat", json=last_assistant).status_code == 422


# --- цикл с инструментами ---
def test_tool_loop_search_and_availability(client, admin_headers, fake_llm):
    med = mk_med(client, admin_headers, name="АЦЦ", active_ingredient="Ацетилцистеин", description="Описание карточки")
    ph = mk_pharm(client, admin_headers, name="Фармамир", address="ул. Тест, 5", phone="+996 555 111 222")
    set_av(client, admin_headers, med, ph, status="in_stock", qty=3)

    llm = fake_llm(
        [
            Turn("", [ToolCall("t1", "search_medicines", {"query": "ацц"})]),
            Turn("", [ToolCall("t2", "get_availability", {"medicine_id": med["id"]})]),
            Turn("АЦЦ есть в аптеке Фармамир, уточните по телефону."),
        ]
    )
    r = ask(client, "Где купить АЦЦ?")
    assert r.status_code == 200, r.text
    body = r.json()
    assert "Фармамир" in body["reply"]
    assert body["sources"] == [{"medicine_id": med["id"], "name": "АЦЦ"}]

    # модель получила результаты инструментов, а системный промпт и инструменты передаются каждый раз
    assert len(llm.calls) == 3
    first_tool = json.loads(llm.calls[1]["messages"][-1]["content"])
    assert first_tool["found"] == 1 and first_tool["medicines"][0]["description"] == "Описание карточки"
    second_tool = json.loads(llm.calls[2]["messages"][-1]["content"])
    ph_row = second_tool["pharmacies"][0]
    assert ph_row["pharmacy"] == "Фармамир" and ph_row["status"] == "in_stock" and ph_row["phone"] == "+996555111222"
    assert llm.calls[0]["system"] == SYSTEM_PROMPT
    assert {t["name"] for t in llm.calls[0]["tools"]} == {"search_medicines", "get_availability"}


def test_tool_errors_are_returned_to_model_not_raised(client, fake_llm):
    llm = fake_llm(
        [
            Turn("", [ToolCall("a", "get_availability", {"medicine_id": "abc"}), ToolCall("b", "get_availability", {"medicine_id": 9999}), ToolCall("c", "nope", {}), ToolCall("d", "search_medicines", {"query": "  "})]),
            Turn("Ничего не нашёл."),
        ]
    )
    r = ask(client, "что угодно")
    assert r.status_code == 200
    results = [json.loads(m["content"]) for m in llm.calls[1]["messages"] if m["role"] == "tool"]
    assert all("error" in x for x in results) and len(results) == 4


def test_stale_availability_is_reported_as_unknown(client, admin_headers, fake_llm):
    from datetime import datetime, timedelta, timezone

    med = mk_med(client, admin_headers, name="Старый")
    ph = mk_pharm(client, admin_headers)
    set_av(client, admin_headers, med, ph, status="in_stock", when=datetime.now(timezone.utc) - timedelta(days=30))
    llm = fake_llm([Turn("", [ToolCall("t", "get_availability", {"medicine_id": med["id"]})]), Turn("ок")])
    ask(client, "наличие")
    row = json.loads(llm.calls[1]["messages"][-1]["content"])["pharmacies"][0]
    assert row["status"] == "unknown" and row["is_stale"] is True


def test_endless_tool_calls_end_with_fallback(client, fake_llm):
    fake_llm([Turn("", [ToolCall(f"t{i}", "search_medicines", {"query": "а"})]) for i in range(10)])
    r = ask(client, "зациклись")
    assert r.status_code == 200 and "переформулировать" in r.json()["reply"]


def test_history_is_trimmed_and_starts_with_user(client, fake_llm):
    llm = fake_llm([Turn("ок")])
    history = []
    for i in range(8):
        history += [{"role": "user", "content": f"в{i}"}, {"role": "assistant", "content": f"о{i}"}]
    assert ask(client, "последний", history).status_code == 200
    sent = llm.calls[0]["messages"]
    assert len(sent) <= 10 and sent[0]["role"] == "user" and sent[-1]["content"] == "последний"


# --- лимиты и ошибки провайдера ---
def test_rate_limit_per_ip(client, fake_llm, monkeypatch):
    monkeypatch.setattr(get_settings(), "chat_rate_limit_requests", 2)
    fake_llm([Turn("1"), Turn("2"), Turn("3")])
    assert ask(client).status_code == 200
    assert ask(client).status_code == 200
    blocked = ask(client)
    assert blocked.status_code == 429 and int(blocked.headers["Retry-After"]) > 0


def test_daily_limit(client, fake_llm, monkeypatch):
    monkeypatch.setattr(get_settings(), "chat_daily_limit", 1)
    fake_llm([Turn("1"), Turn("2")])
    assert ask(client).status_code == 200
    assert ask(client).status_code == 429


def test_llm_failure_returns_502_without_details(client, fake_llm):
    class Boom:
        def complete(self, *a, **k):
            raise LLMError("Anthropic: HTTP 500")

    from app.main import app

    app.dependency_overrides[get_llm_client] = lambda: Boom()
    try:
        r = ask(client)
    finally:
        app.dependency_overrides.pop(get_llm_client, None)
    assert r.status_code == 502 and "Anthropic" not in r.text


# --- форматы запросов к провайдерам (без реальной сети) ---
def _mock_http(handler):
    return httpx.Client(transport=httpx.MockTransport(handler))


CONV = [
    {"role": "user", "content": "Где АЦЦ?"},
    {"role": "assistant", "content": "", "tool_calls": [{"id": "c1", "name": "search_medicines", "arguments": {"query": "АЦЦ"}}]},
    {"role": "tool", "tool_call_id": "c1", "name": "search_medicines", "content": '{"found":1}'},
]
TOOLS = [{"name": "search_medicines", "description": "d", "parameters": {"type": "object", "properties": {}}}]


def test_anthropic_request_and_response_format():
    seen = {}

    def handler(request):
        seen["url"] = str(request.url)
        seen["headers"] = request.headers
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"content": [{"type": "text", "text": "Привет"}, {"type": "tool_use", "id": "u1", "name": "search_medicines", "input": {"query": "x"}}]})

    c = AnthropicClient("KEY", "claude-haiku-5-5", http=_mock_http(handler))
    turn = c.complete("SYS", CONV, TOOLS)
    assert seen["url"] == "https://api.anthropic.com/v1/messages"
    assert seen["headers"]["x-api-key"] == "KEY" and seen["headers"]["anthropic-version"] == "2023-06-01"
    b = seen["body"]
    assert b["model"] == "claude-haiku-5-5" and b["system"] == "SYS"
    assert b["tools"][0]["input_schema"] == TOOLS[0]["parameters"]
    assert b["messages"][1] == {"role": "assistant", "content": [{"type": "tool_use", "id": "c1", "name": "search_medicines", "input": {"query": "АЦЦ"}}]}
    assert b["messages"][2] == {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "c1", "content": '{"found":1}'}]}
    assert turn.text == "Привет" and turn.tool_calls == [ToolCall("u1", "search_medicines", {"query": "x"})]


def test_openai_request_and_response_format():
    seen = {}

    def handler(request):
        seen["url"] = str(request.url)
        seen["headers"] = request.headers
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"choices": [{"message": {"content": None, "tool_calls": [{"id": "k1", "type": "function", "function": {"name": "search_medicines", "arguments": '{"query": "x"}'}}]}}]})

    c = OpenAIClient("KEY", "qwen-test", "https://llm.example/v1/", http=_mock_http(handler))
    turn = c.complete("SYS", CONV, TOOLS)
    assert seen["url"] == "https://llm.example/v1/chat/completions"
    assert seen["headers"]["authorization"] == "Bearer KEY"
    msgs = seen["body"]["messages"]
    assert msgs[0] == {"role": "system", "content": "SYS"}
    assert msgs[2]["tool_calls"][0]["function"] == {"name": "search_medicines", "arguments": '{"query": "АЦЦ"}'}
    assert msgs[3] == {"role": "tool", "tool_call_id": "c1", "content": '{"found":1}'}
    assert seen["body"]["tools"][0]["type"] == "function"
    assert turn.text == "" and turn.tool_calls == [ToolCall("k1", "search_medicines", {"query": "x"})]


def test_provider_http_errors_become_llm_error():
    def handler(request):
        return httpx.Response(401, json={"error": "bad key SECRET"})

    for c in (AnthropicClient("K", "m", http=_mock_http(handler)), OpenAIClient("K", "m", "https://x/v1", http=_mock_http(handler))):
        with pytest.raises(LLMError) as e:
            c.complete("S", [{"role": "user", "content": "q"}], TOOLS)
        assert "SECRET" not in str(e.value) and "401" in str(e.value)
