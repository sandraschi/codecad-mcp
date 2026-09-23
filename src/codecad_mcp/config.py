"""Configuration for codecad-mcp (pydantic-settings, env-driven)."""

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Fallbacks used when an env var is present but blank (e.g. `LLM_MODEL=` in .env).
_DEFAULTS: dict[str, str] = {
    "llm_provider": "ollama",
    "llm_base_url": "http://127.0.0.1:11434/v1",
    "llm_model": "MobiusDevelopment/Bonsai-27B-Q1_0-gguf:latest",
}


class Settings(BaseSettings):
    """codecad-mcp runtime settings."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    backend_port: int = 11082
    frontend_port: int = 11083

    parts_dir: str = "parts"
    exports_dir: str = "exports"

    exec_timeout_seconds: int = 60

    llm_provider: str = _DEFAULTS["llm_provider"]
    llm_base_url: str = _DEFAULTS["llm_base_url"]
    llm_model: str = _DEFAULTS["llm_model"]

    cors_origins: str = "http://127.0.0.1:11083,http://localhost:11083"

    @field_validator("llm_provider", "llm_base_url", "llm_model", mode="after")
    @classmethod
    def _blank_falls_back_to_default(cls, value: str, info) -> str:
        """Treat a blank env var as 'unset' rather than an empty string."""
        if value and value.strip():
            return value
        return _DEFAULTS[info.field_name]

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


_settings: Settings | None = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings
