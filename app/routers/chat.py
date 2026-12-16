from functools import lru_cache
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, model_validator
from sqlalchemy.orm import Session

from app.chat.llm import AnthropicClient, LLMClient, LLMError, OpenAIClient
from app.chat.service import run_chat
from app.config import get_settings
from app.database import get_db
from app.ratelimit import chat_limiter, client_ip

router = APIRouter(prefix="/api/chat", tags=["Чат-бот"])

HISTORY_LIMIT = 10


USER_MAX_CHARS = 1000
ASSISTANT_MAX_CHARS = 8000
ASSISTANT_HISTORY_CHARS = 1500


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=ASSISTANT_MAX_CHARS)

    @model_validator(mode="after")
    def _user_limit(self):
        if self.role == "user" and len(self.content) > USER_MAX_CHARS:
            raise ValueError(f"Сообщение пользователя длиннее {USER_MAX_CHARS} символов")
        return self


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=30)


class ChatSource(BaseModel):
    medicine_id: int
    name: str


class ChatResponse(BaseModel):
    reply: str
    sources: list[ChatSource] = []


class ChatStatus(BaseModel):
    enabled: bool


@lru_cache
def _build_client() -> LLMClient | None:
    s = get_settings()
    if not s.llm_api_key or not s.chat_model:
        return None
    if s.llm_provider == "anthropic":
        return AnthropicClient(api_key=s.llm_api_key, model=s.chat_model)
    if s.llm_provider == "openai" and s.llm_base_url:
        return OpenAIClient(api_key=s.llm_api_key, model=s.chat_model, base_url=s.llm_base_url)
    return None


def get_llm_client() -> LLMClient | None:
    return _build_client()


@router.get("/status", response_model=ChatStatus, summary="Включён ли чат-бот")
def status(client: LLMClient | None = Depends(get_llm_client)):
    return ChatStatus(enabled=client is not None)


@router.post("", response_model=ChatResponse, summary="Вопрос ассистенту (поиск лекарств и справка по карточке)")
def chat(
    data: ChatRequest,
    request: Request,
    db: Session = Depends(get_db),
    client: LLMClient | None = Depends(get_llm_client),
):
    if client is None:
        raise HTTPException(503, "Чат-бот не настроен")
    if data.messages[-1].role != "user":
        raise HTTPException(422, "Последним должно быть сообщение пользователя")

    s = get_settings()
    wait = chat_limiter.hit(
        [
            (f"ip:{client_ip(request)}", s.chat_rate_limit_requests, s.chat_rate_limit_window_seconds),
            ("global:day", s.chat_daily_limit, 86400),
        ]
    )
    if wait:
        raise HTTPException(
            429,
            "Слишком много вопросов. Попробуйте позже.",
            headers={"Retry-After": str(wait)},
        )

    history = [
        {"role": m.role, "content": m.content[:ASSISTANT_HISTORY_CHARS] if m.role == "assistant" else m.content}
        for m in data.messages
    ][-HISTORY_LIMIT:]
    while history and history[0]["role"] != "user":
        history.pop(0)

    try:
        result = run_chat(client, history, db)
    except LLMError as e:
        # без содержимого диалога и ключей
        import logging

        logging.getLogger("uvicorn.error").warning("LLM error: %s", e)
        raise HTTPException(502, "Ассистент временно недоступен. Попробуйте позже.") from e
    return ChatResponse(reply=result.reply, sources=[ChatSource(**x) for x in result.sources])
