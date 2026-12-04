import uuid
import re
import io
import time
import json
import asyncio
import httpx
import hmac
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Header, status, UploadFile, File, Form
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.config import settings
from app.core.database import get_db
from app.api.deps import get_current_user_optional
from app.models.all_models import User

router = APIRouter()

PRESENTON_BACKEND_URL = "http://127.0.0.1:5001"
PRESENTON_FRONTEND_URL = "http://localhost:3001"

# ----------------- SCHEMAS -----------------

class SyncModelRequest(BaseModel):
    model_id: str = "gemini-2.5-flash"
    model_name: Optional[str] = "Gemini 2.5 Flash"
    provider: str = "google"  # google | ollama | openai | anthropic
    is_local: bool = False
    user_email: Optional[str] = "user@aura.ai"

class GenerateDeckRequest(BaseModel):
    prompt: str
    source_text: Optional[str] = None
    model_id: str = "gemini-2.5-flash"
    slide_count: int = 6
    tone: str = "investor_pitch"
    theme_preference: Optional[str] = "aura_indigo"
    aspect_ratio: str = "16:9"


# ----------------- MICROSERVICE STATUS & MODEL SYNC -----------------

@router.get("/status")
async def get_presenton_status():
    """
    Checks real-time connectivity to the Presenton Studio Microservice
    (both Next.js Frontend port 3001 and FastAPI Backend port 5001).
    """
    fastapi_online = False
    nextjs_online = False
    fastapi_details = None

    async with httpx.AsyncClient(timeout=2.0) as client:
        # Check Presenton FastAPI Microservice (port 5001)
        try:
            res_backend = await client.get(f"{PRESENTON_BACKEND_URL}/api/v1/auth/status")
            if res_backend.status_code == 200:
                fastapi_online = True
                fastapi_details = res_backend.json()
        except Exception:
            fastapi_online = False

        # Check Presenton Next.js Microservice (port 3001)
        try:
            res_frontend = await client.get(f"{PRESENTON_FRONTEND_URL}/upload")
            if res_frontend.status_code in (200, 304, 307, 308):
                nextjs_online = True
        except Exception:
            nextjs_online = False

    is_healthy = fastapi_online and nextjs_online

    return {
        "status": "online" if is_healthy else ("degraded" if (fastapi_online or nextjs_online) else "offline"),
        "service": "AuraAI Slide Studio Engine",
        "presenton_frontend_url": f"{PRESENTON_FRONTEND_URL}/upload",
        "presenton_backend_url": PRESENTON_BACKEND_URL,
        "fastapi_online": fastapi_online,
        "nextjs_online": nextjs_online,
        "fastapi_details": fastapi_details
    }


@router.post("/sync-model")
async def sync_selected_model_to_presenton(req: SyncModelRequest):
    """
    Synchronizes the model selected by the user in Explore Models
    directly into Presenton's provider settings on Port 5001.
    Bypasses API key prompt in Presenton completely!
    """
    payload: Dict[str, Any] = {
        "DISABLE_IMAGE_GENERATION": False,
        "WEB_GROUNDING": True,
    }

    provider_lower = req.provider.lower()
    model_id_lower = req.model_id.lower()

    if provider_lower == "google" or "gemini" in model_id_lower:
        payload["LLM"] = "google"
        payload["GOOGLE_API_KEY"] = settings.GEMINI_API_KEY or ""
        payload["GOOGLE_MODEL"] = "models/gemini-flash-lite-latest"

    elif req.is_local or provider_lower == "ollama" or "aura" in model_id_lower or "qwen" in model_id_lower or "llama" in model_id_lower or "deepseek" in model_id_lower:
        payload["LLM"] = "ollama"
        payload["OLLAMA_URL"] = settings.OLLAMA_BASE_URL or "http://localhost:11434"

        # Resolve to actual installed Ollama model tag
        ollama_model = req.model_id
        try:
            async with httpx.AsyncClient(timeout=2.0) as client:
                res = await client.get(f"{payload['OLLAMA_URL']}/api/tags")
                if res.status_code == 200:
                    models_data = res.json().get("models", [])
                    available_tags = [m.get("model") or m.get("name") for m in models_data if isinstance(m, dict)]
                    if ollama_model not in available_tags:
                        clean_req = ollama_model.lower().replace("-", "").replace(".", "").replace(":", "")
                        matched = None
                        for tag in available_tags:
                            clean_tag = tag.lower().replace("-", "").replace(".", "").replace(":", "")
                            if (
                                ("aura" in clean_req and "aura" in clean_tag)
                                or ("qwen" in clean_req and "qwen" in clean_tag)
                                or ("llama" in clean_req and "llama" in clean_tag)
                                or ("deepseek" in clean_req and "deepseek" in clean_tag)
                                or (clean_req in clean_tag or clean_tag in clean_req)
                            ):
                                matched = tag
                                break
                        if matched:
                            ollama_model = matched
                        elif available_tags:
                            ollama_model = available_tags[0]
        except Exception:
            if "aura" in model_id_lower or "qwen" in model_id_lower:
                ollama_model = "qwen2.5-coder:3b"

        payload["OLLAMA_MODEL"] = ollama_model

    elif provider_lower == "openai" or "gpt" in model_id_lower:
        payload["LLM"] = "openai"
        payload["OPENAI_MODEL"] = req.model_id
        payload["OPENAI_API_KEY"] = settings.OPENAI_API_KEY or ""

    elif provider_lower == "anthropic" or "claude" in model_id_lower:
        payload["LLM"] = "anthropic"
        payload["ANTHROPIC_MODEL"] = req.model_id
        payload["ANTHROPIC_API_KEY"] = getattr(settings, "ANTHROPIC_API_KEY", "")

    elif provider_lower == "deepseek":
        payload["LLM"] = "deepseek"
        payload["DEEPSEEK_MODEL"] = req.model_id
        payload["DEEPSEEK_API_KEY"] = getattr(settings, "DEEPSEEK_API_KEY", "")

    else:
        payload["LLM"] = "google"
        payload["GOOGLE_API_KEY"] = settings.GEMINI_API_KEY or ""
        payload["GOOGLE_MODEL"] = "models/gemini-flash-lite-latest"

    # Forward to Presenton FastAPI provider-settings endpoint
    applied_to_presenton = False
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            res = await client.put(
                f"{PRESENTON_BACKEND_URL}/api/v1/admin/provider-settings",
                json=payload
            )
            if res.status_code == 200:
                applied_to_presenton = True
    except Exception as e:
        print(f"[Model Sync Warning]: Presenton port 5001 not reachable yet: {e}")

    # Also mirror into userConfig.json
    try:
        config_path = r"c:\Users\DELL\Desktop\venkyAi\presenton\app_data\userConfig.json"
        with open(config_path, "w", encoding="utf-8") as f:
            json.dump({**payload, "AUTH_USERNAME": req.user_email or "Venkatesh"}, f, indent=2)
    except Exception:
        pass

    return {
        "status": "success",
        "synced": applied_to_presenton,
        "active_model": req.model_id,
        "provider": payload.get("LLM"),
        "user_email": req.user_email
    }


class DeductTokensRequest(BaseModel):
    user_email: Optional[str] = "Venkatesh"
    input_tokens: int = Field(default=0, ge=0, le=2_000_000)
    output_tokens: int = Field(default=0, ge=0, le=2_000_000)
    thinking_tokens: int = Field(default=0, ge=0, le=2_000_000)
    model: str = "gemini-2.5-flash"
    description: Optional[str] = "Slide Studio Generation"

@router.post("/deduct-tokens")
async def deduct_tokens_api(
    req: DeductTokensRequest,
    current_user: User = Depends(get_current_user_optional),
    x_internal_service_token: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    """
    Deducts user credits proportionally based on exact input and output tokens
    used during slide generation or editing in Slide Studio for any active model.
    """
    from app.models.all_models import CreditAccount, CreditLedgerEntry

    total_tokens = req.input_tokens + req.output_tokens
    if total_tokens <= 0:
        return {"success": True, "credits_deducted": 0.0}

    # Input: 100 credits/1M tokens, Output: 300 credits/1M tokens, Thinking: 150 credits/1M tokens
    in_cost = (req.input_tokens / 1_000_000.0) * 100.0
    out_cost = (req.output_tokens / 1_000_000.0) * 300.0
    think_cost = (req.thinking_tokens / 1_000_000.0) * 150.0 if req.thinking_tokens > 0 else 0.0
    calculated = in_cost + out_cost + think_cost
    credits_cost = round(max(0.01, calculated if calculated > 0 else (total_tokens / 1_000_000.0) * 250.0), 4)

    # Resolve user: authenticated session always bills itself; internal service token required for user_email when configured
    user = None
    if current_user and getattr(current_user, "id", None) != "guest_user_default":
        user = current_user
    else:
        secret = (getattr(settings, "INTERNAL_SERVICE_SECRET", "") or "").strip()
        if secret and (not x_internal_service_token or not hmac.compare_digest(x_internal_service_token.encode(), secret.encode())):
            raise HTTPException(status_code=401, detail="Authentication or valid internal service token required.")
        if req.user_email:
            user_query = await db.execute(select(User).where(User.email == req.user_email.strip()))
            user = user_query.scalars().first()
        if not user:
            user_query = await db.execute(select(User))
            user = user_query.scalars().first()

    if not user:
        return {"success": False, "error": "No user found"}

    account_query = await db.execute(select(CreditAccount).where(CreditAccount.user_id == user.id))
    credit_account = account_query.scalar_one_or_none()
    if not credit_account:
        return {"success": False, "error": "No credit account found"}

    current_bal = float(credit_account.balance or 0)
    new_bal = current_bal - credits_cost
    setattr(credit_account, "balance", float(new_bal))

    ledger = CreditLedgerEntry(
        id=str(uuid.uuid4()),
        user_id=str(user.id),
        amount=-credits_cost,
        category="inference",
        model_id=req.model,
        balance_after=new_bal,
        audit_reason=f"{req.description} ({req.input_tokens} In, {req.output_tokens} Out tokens)"
    )
    db.add(ledger)
    await db.commit()

    return {
        "success": True,
        "credits_deducted": credits_cost,
        "new_balance": new_bal,
        "tokens": {
            "input": req.input_tokens,
            "output": req.output_tokens,
            "thinking": req.thinking_tokens,
            "total": total_tokens
        }
    }


@router.get("/health")
async def presentation_health():
    return {
        "status": "online",
        "service": "AURAai Presentation Studio Proxy",
        "version": "2.0.0"
    }
