import json
import os
import pathlib
import secrets
from typing import Optional
from pydantic_settings import BaseSettings

BASE_DIR = pathlib.Path(__file__).resolve().parent.parent.parent
_RUNTIME_SECRETS_FILE = BASE_DIR / "data" / ".runtime_secrets.json"


def _load_or_create_dev_secret(name: str) -> str:
    """
    Loads an ephemeral per-install random secret from gitignored backend/data/.runtime_secrets.json
    when not provided via environment variables or .env (avoiding hardcoded defaults in source).
    """
    env_val = os.getenv(name)
    if env_val:
        return env_val
    data = {}
    try:
        if _RUNTIME_SECRETS_FILE.exists():
            parsed = json.loads(_RUNTIME_SECRETS_FILE.read_text(encoding="utf-8"))
            if isinstance(parsed, dict):
                data = parsed
        if name in data and isinstance(data[name], str) and len(data[name]) >= 32:
            return data[name]
        generated = secrets.token_urlsafe(32)
        data[name] = generated
        _RUNTIME_SECRETS_FILE.parent.mkdir(parents=True, exist_ok=True)
        _RUNTIME_SECRETS_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")
        return generated
    except Exception:
        return secrets.token_urlsafe(32)


class Settings(BaseSettings):
    PROJECT_NAME: str = "AuraAI — Multi-Model AI Chat Platform"
    API_V1_STR: str = "/api/v1"
    DATABASE_URL: str = "postgresql+asyncpg://localhost:5432/mvai"
    REDIS_URL: str = ""
    SECRET_KEY: str = _load_or_create_dev_secret("SECRET_KEY")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    ENCRYPTION_MASTER_KEY: str = _load_or_create_dev_secret("ENCRYPTION_MASTER_KEY")
    INTERNAL_SERVICE_SECRET: str = ""
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_NODES: str = ""
    VLLM_NODES: str = ""
    VLLM_MODEL: str = "Qwen/Qwen2.5-7B-Instruct"
    VLLM_API_KEY: Optional[str] = None
    GEMINI_API_KEY: Optional[str] = None
    OPENAI_API_KEY: Optional[str] = None

    class Config:
        case_sensitive = True
        env_file = str(BASE_DIR / ".env")
        extra = "allow"

settings = Settings()
