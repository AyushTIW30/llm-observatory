from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


def _split(value: str) -> list[str]:
    return list(dict.fromkeys(item.strip() for item in value.split(",") if item.strip()))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://observatory:observatory@localhost:5432/observatory"
    redis_url: str = "redis://localhost:6379/0"
    mock_llm: bool = True

    # Comma-separated LiteLLM model names. No defaults: they always come from the environment.
    models: str = ""
    fallback_models: str = ""
    judge_model: str = ""
    mock_fail_models: str = ""

    llm_timeout_seconds: float = 30
    llm_max_retries: int = 2
    llm_retry_backoff_seconds: float = 0.5

    openai_api_key: str = ""
    gemini_api_key: str = ""
    anthropic_api_key: str = ""
    groq_api_key: str = ""
    openrouter_api_key: str = ""

    @property
    def model_list(self) -> list[str]:
        return _split(self.models)

    @property
    def fallback_list(self) -> list[str]:
        return [m for m in _split(self.fallback_models) if m in self.model_list]

    @property
    def mock_fail_list(self) -> list[str]:
        return _split(self.mock_fail_models)

    def api_key_for(self, model: str) -> str | None:
        provider = model.split("/", 1)[0]
        return getattr(self, f"{provider}_api_key", "") or None


@lru_cache
def get_settings() -> Settings:
    return Settings()
