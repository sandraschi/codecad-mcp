"""Configuration for codecad-mcp (pydantic-settings, env-driven)."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """codecad-mcp runtime settings."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    backend_port: int = 11082
    frontend_port: int = 11083

    parts_dir: str = "parts"
    exports_dir: str = "exports"

    exec_timeout_seconds: int = 60

    llm_provider: str = "ollama"
    llm_base_url: str = "http://127.0.0.1:11434/v1"
    llm_model: str = "muse-glimmer-131k:latest"

    cors_origins: str = "http://127.0.0.1:11083,http://localhost:11083"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


_settings: Settings | None = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings
