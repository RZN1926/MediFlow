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

    admin_email: str = "admin@example.com"
    admin_password: str = "change-me-admin"
    admin_full_name: str = "Administrator"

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
