from typing import Annotated, Literal, Self

from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "test", "production"] = "development"
    mongodb_uri: SecretStr
    mongodb_db_name: str
    cors_allowed_origins: Annotated[list[str], NoDecode] = []
    # The folder of the finished website. Empty when another server shows it, as in development.
    site_folder: str = ""
    compiler_url: str
    compiler_shared_secret: SecretStr
    # Gemini reads pictures and PDFs. Groq does the text and LaTeX. NVIDIA is the backup for both.
    gemini_api_key: SecretStr = SecretStr("")
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    gemini_model: str = "gemini-3.5-flash-lite"
    groq_api_key: SecretStr = SecretStr("")
    groq_base_url: str = "https://api.groq.com/openai/v1"
    groq_model: str = "openai/gpt-oss-120b"
    groq_tokens_per_minute: int = 8000
    nvidia_api_key: SecretStr = SecretStr("")
    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    nvidia_model: str = "nvidia/nemotron-3.5-super-vl-120b-a12b"
    ai_daily_limit: int = 30
    address_requests_per_minute: int = 300
    # Render's free plan has no separate step for migrations, so the live service runs them itself.
    migrate_on_start: bool = False
    render_git_commit: str = "local"  # set by Render

    @field_validator("cors_allowed_origins", mode="before")
    @classmethod
    def split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [part.strip().rstrip("/") for part in value.split(",") if part.strip()]
        return value

    @model_validator(mode="after")
    def safe_production(self) -> Self:
        if "*" in self.cors_allowed_origins:
            raise ValueError("CORS_ALLOWED_ORIGINS must list exact addresses, not *")
        if self.app_env == "production":
            if not self.site_folder and not self.cors_allowed_origins:
                raise ValueError("CORS_ALLOWED_ORIGINS or SITE_FOLDER is required")
            if not self.compiler_url.startswith(("https://", "http://127.0.0.1:")):
                raise ValueError("COMPILER_URL must use https, or be in the same container")
            if len(self.compiler_shared_secret.get_secret_value()) < 32:
                raise ValueError("COMPILER_SHARED_SECRET is too short")
        return self
