from typing import Annotated, Literal, Self

from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "test", "production"] = "development"
    mongodb_uri: SecretStr
    mongodb_db_name: str
    firebase_project_id: str
    firebase_service_account_json: SecretStr = SecretStr("")
    firebase_auth_emulator_host: str = ""
    cors_allowed_origins: Annotated[list[str], NoDecode] = []
    compiler_url: str
    compiler_shared_secret: SecretStr
    nvidia_api_key: SecretStr = SecretStr("")
    ai_base_url: str = "https://integrate.api.nvidia.com/v1"
    ai_text_model: str = "nvidia/nemotron-3.5-super-vl-120b-a12b"
    ai_vision_model: str = "nvidia/nemotron-3.5-super-vl-120b-a12b"
    ai_daily_limit: int = 30
    address_requests_per_minute: int = 300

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
            if self.firebase_auth_emulator_host:
                raise ValueError("The Firebase emulator accepts forged tokens; unset it")
            if not self.firebase_service_account_json.get_secret_value():
                raise ValueError("FIREBASE_SERVICE_ACCOUNT_JSON is required")
            if not self.cors_allowed_origins:
                raise ValueError("CORS_ALLOWED_ORIGINS is required")
            if not self.compiler_url.startswith("https://"):
                raise ValueError("COMPILER_URL must use https")
            if len(self.compiler_shared_secret.get_secret_value()) < 32:
                raise ValueError("COMPILER_SHARED_SECRET is too short")
        return self
