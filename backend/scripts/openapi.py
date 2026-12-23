"""Prints the API description as JSON. The frontend's types are made from it."""

import json

from app.core.config import Settings
from app.main import create_app

settings = Settings(
    _env_file=None,  # type: ignore[call-arg]
    app_env="test",
    mongodb_uri="mongodb://unused",
    mongodb_db_name="unused",
    firebase_project_id="unused",
    cors_allowed_origins=["http://localhost:3000"],
    compiler_url="http://unused",
    compiler_shared_secret="u" * 32,
)
print(json.dumps(create_app(settings).openapi()))
