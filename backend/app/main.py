from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import asyncio
import json
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.config import settings
from app.api.auth import router as auth_router
from app.api.deps import get_current_user
from app.models.all_models import User, CreditAccount
from app.core.database import get_db
from app.api.sync import router as sync_router
from app.api.chat import router as chat_router
from app.api.code import router as code_router
from app.api.code_review import router as code_review_router
from app.api.developer_keys import router as developer_keys_router
from app.api.openai_compat import router as openai_compat_router
from app.api.langflow_proxy import router as langflow_router
from app.api.documents import router as documents_router
from app.api.prompt_studio import router as prompt_studio_router
from app.api.workflows import router as workflows_router
from app.api.presentation_studio import router as presentation_router
from app.api.admin import router as admin_router
from app.api.plugins import router as plugins_router
from app.api.byok_keys import router as byok_keys_router
from app.api.knowledge_base import router as knowledge_base_router
from app.core.rate_limiter import RateLimitMiddleware, rate_limiter
from app.core.guardrails import guardrail_engine
from app.core.load_balancer import llm_load_balancer
from pydantic import BaseModel
from typing import Optional, List, Any

class ChatRequest(BaseModel):
    prompt: str
    modelId: str = "llama-3-3-70b"
    executionMode: str = "byok"
    enableWebSearch: bool = False
    attachments: Optional[List[Any]] = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.core.database import engine, Base, db_url
    from app.models import all_models
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    except Exception as e:
        print(f"PostgreSQL Database startup log ({db_url}): {e}")
    yield


from fastapi.responses import StreamingResponse, JSONResponse

app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    lifespan=lifespan
)

@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    import traceback
    print(f"Global Exception: {exc}\n{traceback.format_exc()}")
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal Server Error: {str(exc)}"}
    )





# Distributed Sliding-Window Rate Limiter (inside CORS so 429s still carry CORS headers)
app.add_middleware(RateLimitMiddleware)

# CORS setup for React Vite frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(sync_router, prefix="/api/v1", tags=["sync"])
app.include_router(chat_router, prefix="/api/v1/chat", tags=["chat"])
app.include_router(code_router, prefix="/api/v1/code", tags=["code"])
app.include_router(code_review_router, prefix="/api/v1/code-review", tags=["code-review"])
app.include_router(developer_keys_router, prefix="/api/v1/developer-keys", tags=["developer-keys"])
app.include_router(langflow_router, prefix="/api/v1/langflow", tags=["langflow-proxy"])
app.include_router(documents_router, prefix="/api/v1/documents", tags=["documents"])
app.include_router(openai_compat_router, prefix="/v1", tags=["openai-compat"])
app.include_router(openai_compat_router, prefix="/api/v1/openai", tags=["openai-compat-alt"])
app.include_router(prompt_studio_router, prefix="/api/v1/prompts", tags=["prompt-studio"])
app.include_router(workflows_router, prefix="/api/v1/workflows", tags=["workflows-generator"])
app.include_router(presentation_router, prefix="/api/v1/presentation", tags=["presentation-studio"])
app.include_router(admin_router, prefix="/api/v1/admin", tags=["admin-governance"])
app.include_router(plugins_router, prefix="/api/v1/plugins", tags=["plugins"])
app.include_router(byok_keys_router, prefix="/api/v1/byok-keys", tags=["byok-keys"])
app.include_router(knowledge_base_router, prefix="/api/v1/knowledge-base", tags=["knowledge-base"])


@app.get("/api/v1/health")
async def health_check():
    return {
        "status": "online",
        "service": "AuraAI FastAPI Platform",
        "version": "1.0.0",
        "ollama_inference": "ready",
        "gateway": "active",
        "ollama_nodes": llm_load_balancer.get_ollama_nodes(),
    }

@app.get("/api/v1/gateway/status")
async def gateway_status():
    return {
        "status": "active",
        "rate_limiter": rate_limiter.get_status(),
        "guardrails": guardrail_engine.get_status(),
        "load_balancer": llm_load_balancer.get_status(),
    }

@app.get("/api/v1/models")
async def list_models():
    return [
        {"id": "gemini-2.5-flash", "name": "Gemini 2.5 Flash", "provider": "google", "credits": 2},
        {"id": "qwen2.5-coder:3b", "name": "Aura Ai", "provider": "ollama", "credits": 0, "is_local": True},
        {"id": "aura-ai", "name": "Aura Ai", "provider": "ollama", "credits": 0, "is_local": True},
        {"id": "gpt-4o", "name": "GPT-4o", "provider": "openai", "credits": 4},
        {"id": "llama-3-3-70b", "name": "Llama 3.3 70B", "provider": "ollama", "credits": 3, "is_local": True},
        {"id": "deepseek-r1-distill", "name": "DeepSeek R1", "provider": "ollama", "credits": 3, "is_local": True}
    ]

@app.get("/api/v1/credits/balance")
async def get_credit_balance(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(CreditAccount).where(CreditAccount.user_id == current_user.id))
    credit_account = result.scalar_one_or_none()
    balance = credit_account.balance if credit_account else 0
    
    return {
        "balance": balance, 
        "monthly_quota": 250, 
        "user": current_user.full_name,
        "email": current_user.email
    }
