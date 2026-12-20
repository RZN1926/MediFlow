"""Простой ограничитель неудачных попыток входа (в памяти процесса).

Считаем неудачи отдельно по email и по IP: перебор пароля к одному аккаунту
останавливается даже при смене IP. Для одного процесса uvicorn этого достаточно;
при нескольких воркерах/репликах нужен общий стор (Redis) или лимит на уровне nginx.
"""
import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, Request, status

from app.config import get_settings


class FailureLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def _prune(self, key: str, now: float, window: int) -> deque[float]:
        q = self._hits[key]
        while q and now - q[0] > window:
            q.popleft()
        if not q:
            self._hits.pop(key, None)
            return deque()
        return q

    def retry_after(self, keys: list[str]) -> int:
        """Сколько секунд ждать, если лимит исчерпан; 0 — можно пробовать."""
        s = get_settings()
        now = time.monotonic()
        wait = 0
        with self._lock:
            for key in keys:
                q = self._prune(key, now, s.login_window_seconds)
                if len(q) >= s.login_max_attempts:
                    wait = max(wait, int(s.login_window_seconds - (now - q[0])) + 1)
        return wait

    def fail(self, keys: list[str]) -> None:
        now = time.monotonic()
        with self._lock:
            for key in keys:
                self._hits[key].append(now)

    def reset(self, keys: list[str] | None = None) -> None:
        with self._lock:
            if keys is None:
                self._hits.clear()
            else:
                for key in keys:
                    self._hits.pop(key, None)


login_limiter = FailureLimiter()


class RequestLimiter:
    """Скользящее окно: не более `limit` запросов за `window` секунд на каждый ключ (все ключи проверяются разом)."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def hit(self, rules: list[tuple[str, int, int]]) -> int:
        """rules: [(ключ, лимит, окно_сек)]. 0 — запрос принят и записан; иначе сколько секунд ждать."""
        now = time.monotonic()
        with self._lock:
            wait = 0
            queues = []
            for key, limit, window in rules:
                q = self._hits[key]
                while q and now - q[0] > window:
                    q.popleft()
                if len(q) >= limit:
                    wait = max(wait, int(window - (now - q[0])) + 1)
                queues.append(q)
            if wait:
                return wait
            for q in queues:
                q.append(now)
            return 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


chat_limiter = RequestLimiter()
request_limiter = RequestLimiter()  # POST /api/requests


def client_ip(request: Request) -> str:
    # За nginx настоящий адрес приходит в X-Real-IP (см. frontend/nginx.conf)
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")


def login_keys(request: Request, email: str) -> list[str]:
    return [f"email:{email.strip().lower()}", f"ip:{client_ip(request)}"]


def ensure_not_blocked(keys: list[str]) -> None:
    wait = login_limiter.retry_after(keys)
    if wait:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Слишком много неудачных попыток входа. Попробуйте позже.",
            headers={"Retry-After": str(wait)},
        )
