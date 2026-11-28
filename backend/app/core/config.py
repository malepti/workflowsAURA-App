import os
import pathlib
from pydantic_settings import BaseSettings
from typing import Optional

BASE_DIR = pathlib.Path(__file__).resolve().parent.parent.parent

class Settings(BaseSettings):
    PROJECT_NAME: str = "AuraAI — Multi-Model AI Chat Platform"
    API_V1_STR: str = "/api/v1"
    DATABASE_URL: str = "postgresql+asyncpg://mvai_user:8uCbu1MRJsOunGxVLgA5x8nCN0gwuqiI@dpg-db2hpj3bc2fs738n1bpg-a/mvai"
    REDIS_URL: str = "rediss://default:gQAAAAAAAu-_AAIgcDI4NmFjYTMzYTdkZTU0MTIyYjk3YjMxYzEyYTA4MjRhYg@needed-wallaby-192447.upstash.io:6379"
    SECRET_KEY: str = "auraai-dev-secret-key-32-chars-minimum-needed!!"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7 # 7 days
    ENCRYPTION_MASTER_KEY: str = "super_secure_master_aes256_key!"
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    GEMINI_API_KEY: Optional[str] = None
    OPENAI_API_KEY: Optional[str] = None

    class Config:
        case_sensitive = True
        env_file = str(BASE_DIR / ".env")
        extra = "allow"

settings = Settings()
