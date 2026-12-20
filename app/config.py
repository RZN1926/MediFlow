from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SECRET = "change-me"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"
    database_url: str = "sqlite:///./medicine_access.db"
    secret_key: str = DEFAULT_SECRET
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 480
    availability_stale_days: int = 7
    cors_origins: str = "http://localhost:5173,http://localhost:3000"

    # Ограничение неудачных попыток входа: не более N за окно (секунды)
    login_max_attempts: int = 5
    login_window_seconds: int = 900

    # Защита POST /api/requests от спама (в памяти процесса)
    request_rate_limit_ip: int = 5  # запросов с одного IP за окно
    request_rate_limit_ip_window_seconds: int = 600
    request_rate_limit_phone: int = 3  # запросов на один телефон за окно
    request_rate_limit_phone_window_seconds: int = 3600
    request_daily_limit: int = 1000  # всего запросов в сутки

    # ИИ-ассистент. Работает, только если задан LLM_API_KEY.
    # llm_provider: "anthropic" (Claude) или "openai" (любой OpenAI-совместимый API, например Qwen у провайдера)
    llm_provider: str = "anthropic"
    llm_api_key: str = ""
    llm_model: str = ""  # для anthropic по умолчанию claude-haiku-5-5; для openai обязательна
    llm_base_url: str = ""  # только для openai: адрес API, например https://.../v1
    chat_rate_limit_requests: int = 20  # на один IP
    chat_rate_limit_window_seconds: int = 600
    chat_daily_limit: int = 500  # всего запросов к ассистенту в сутки (защита бюджета)

    admin_email: str = "admin@example.com"
    admin_password: str = "change-me-admin"
    admin_full_name: str = "Administrator"

    @property
    def chat_model(self) -> str:
        if self.llm_model:
            return self.llm_model
        return "claude-haiku-5-5" if self.llm_provider == "anthropic" else ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.environment == "production" and (
        settings.secret_key == DEFAULT_SECRET or settings.admin_password == "change-me-admin"
    ):
        raise RuntimeError("В production задайте SECRET_KEY и ADMIN_PASSWORD в переменных окружения.")
    return settings
