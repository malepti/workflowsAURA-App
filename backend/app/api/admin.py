import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user_optional
from app.core.config import settings
from app.core.database import get_db
from app.core.guardrails import guardrail_engine
from app.core.load_balancer import llm_load_balancer
from app.core.rate_limiter import rate_limiter
from app.models.all_models import (
    AuditLog,
    CreditAccount,
    CreditLedgerEntry,
    Message,
    ModelRegistry,
    User,
    UserSubscription,
)

router = APIRouter()


class GrantCreditsPayload(BaseModel):
    amount: float = Field(..., gt=0, le=100000)
    reason: str = "Admin Credit Adjustment"


class UpdateModelGovernancePayload(BaseModel):
    creditsPerRequest: int = Field(..., ge=0, le=10000)
    isOnline: bool


def _enforce_admin_access(current_user: Optional[User]) -> None:
    if current_user and getattr(current_user, "id", None) != "guest_user_default":
        if str(getattr(current_user, "role", "user") or "user").lower() != "admin":
            raise HTTPException(status_code=403, detail="Administrator role required.")


def _format_relative_time(dt: Any) -> str:
    if not isinstance(dt, datetime):
        return "Just now"
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    diff = now - dt
    secs = max(0, int(diff.total_seconds()))
    if secs < 60:
        return "Just now"
    if secs < 3600:
        mins = secs // 60
        return f"{mins} min{'s' if mins != 1 else ''} ago"
    if secs < 86400:
        hrs = secs // 3600
        return f"{hrs} hour{'s' if hrs != 1 else ''} ago"
    days = secs // 86400
    if days == 1:
        return "Yesterday"
    return f"{days} days ago"


async def _scalar_int(db: AsyncSession, stmt: Any) -> int:
    result = await db.execute(stmt)
    val: Any = result.scalar()
    return int(val or 0)


async def _scalar_float(db: AsyncSession, stmt: Any) -> float:
    result = await db.execute(stmt)
    val: Any = result.scalar()
    return float(val or 0.0)


async def _probe_ollama_cluster() -> Dict[str, Any]:
    nodes = llm_load_balancer.get_ollama_nodes()
    primary_url = nodes[0] if nodes else settings.OLLAMA_BASE_URL
    loaded_models: List[str] = []
    latencies: List[float] = []
    healthy_nodes = 0

    async with httpx.AsyncClient(timeout=2.5) as client:
        for url in nodes:
            t0 = time.perf_counter()
            try:
                resp = await client.get(f"{url.rstrip('/')}/api/tags")
                elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
                if resp.status_code == 200:
                    healthy_nodes += 1
                    latencies.append(elapsed_ms)
                    for m in resp.json().get("models", []):
                        name = m.get("name")
                        if name and name not in loaded_models:
                            loaded_models.append(name)
            except Exception:
                continue

    if healthy_nodes == 0:
        cluster_status = "offline"
    elif not loaded_models or healthy_nodes < len(nodes):
        cluster_status = "degraded"
    else:
        cluster_status = "healthy"

    avg_latency_ms = round(sum(latencies) / len(latencies)) if latencies else 0
    return {
        "status": cluster_status,
        "modelsLoaded": len(loaded_models),
        "loadedModelNames": loaded_models,
        "avgLatencyMs": avg_latency_ms,
        "serverUrl": primary_url,
        "healthyNodes": healthy_nodes,
        "totalNodes": len(nodes),
    }


@router.get("/overview")
async def get_admin_overview(db: AsyncSession = Depends(get_db)):
    """
    Live platform overview aggregated from PostgreSQL tables, live Ollama
    node probes, and runtime gateway telemetry (rate limiter, guardrails, LLM LB).
    """
    ollama_status = await _probe_ollama_cluster()

    db_connected = True
    total_users = 0
    active_users_24h = 0
    request_volume = 0
    local_requests = 0
    cloud_requests = 0
    total_credits_consumed = 0.0
    provider_costs_usd = 0.0

    try:
        cutoff_24h = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=24)

        total_users = await _scalar_int(db, select(func.count(User.id)))
        active_users_24h = await _scalar_int(
            db,
            select(func.count(User.id)).where(
                User.is_active.is_(True),
                or_(User.updated_at >= cutoff_24h, User.created_at >= cutoff_24h),
            ),
        )

        # Assistant replies represent completed AI requests
        request_volume = await _scalar_int(
            db,
            select(func.count(Message.id)).where(Message.role == "assistant"),
        )
        local_requests = await _scalar_int(
            db,
            select(func.count(Message.id)).where(
                Message.role == "assistant",
                or_(
                    Message.model_used.ilike("%ollama%"),
                    Message.model_used.ilike("%aura%"),
                    Message.model_used.ilike("%qwen%"),
                    Message.model_used.ilike("%llama%"),
                    Message.model_used.ilike("%deepseek%"),
                ),
            ),
        )
        cloud_requests = max(0, request_volume - local_requests)

        debit_sum = await _scalar_float(
            db,
            select(func.coalesce(func.sum(func.abs(CreditLedgerEntry.amount)), 0.0)).where(
                CreditLedgerEntry.amount < 0
            ),
        )
        total_credits_consumed = round(debit_sum, 2)

        # Estimate platform-borne provider spend ($0.002 per managed credit consumed, excluding user BYOK)
        managed_debits = await _scalar_float(
            db,
            select(func.coalesce(func.sum(Message.credits_consumed), 0.0)).where(
                Message.role == "assistant",
                Message.execution_mode == "platform_managed",
            ),
        )
        provider_costs_usd = round(managed_debits * 0.002, 4)
    except Exception as db_err:
        db_connected = False
        print(f"[AdminOverview] DB query fallback: {db_err}")

    lb_status = llm_load_balancer.get_status()
    endpoints = lb_status.get("endpoints", [])
    total_lb_reqs = sum(int(ep.get("total_requests", 0)) for ep in endpoints)
    total_lb_fails = sum(int(ep.get("total_failures", 0)) for ep in endpoints)
    error_rate_percent = (
        round((total_lb_fails / total_lb_reqs) * 100, 2) if total_lb_reqs > 0 else 0.0
    )

    return {
        "dbConnected": db_connected,
        "totalUsers": total_users,
        "activeUsers": active_users_24h,
        "requestVolume": request_volume,
        "cloudRequests": cloud_requests,
        "localRequests": local_requests,
        "totalCreditsConsumed": total_credits_consumed,
        "providerCostsUsd": provider_costs_usd,
        "errorRatePercent": error_rate_percent,
        "localOllamaStatus": ollama_status,
        "gateway": {
            "rateLimiter": rate_limiter.get_status(),
            "guardrails": guardrail_engine.get_status(),
            "loadBalancer": lb_status,
        },
        "refreshedAt": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/users")
async def list_admin_users(db: AsyncSession = Depends(get_db)):
    try:
        users_res = await db.execute(select(User).order_by(User.created_at.desc()))
        users = users_res.scalars().all()

        credit_res = await db.execute(select(CreditAccount))
        credits_map = {
            str(getattr(c, "user_id", "")): float(getattr(c, "balance", 0.0) or 0.0)
            for c in credit_res.scalars().all()
        }

        sub_res = await db.execute(
            select(UserSubscription).where(UserSubscription.status == "active")
        )
        plans_map = {
            str(getattr(s, "user_id", "")): str(getattr(s, "plan_id", "free") or "free")
            for s in sub_res.scalars().all()
        }

        return {
            "dbConnected": True,
            "users": [
                {
                    "id": str(getattr(u, "id", "")),
                    "name": str(getattr(u, "full_name", "")),
                    "email": str(getattr(u, "email", "")),
                    "plan": plans_map.get(str(getattr(u, "id", "")), "free"),
                    "credits": round(credits_map.get(str(getattr(u, "id", "")), 0.0), 2),
                    "status": "active" if bool(getattr(u, "is_active", True)) else "suspended",
                    "role": str(getattr(u, "role", "user") or "user"),
                    "createdAt": (
                        getattr(u, "created_at").isoformat()
                        if getattr(u, "created_at", None) is not None
                        else None
                    ),
                }
                for u in users
            ],
        }
    except Exception as e:
        print(f"[AdminUsers] DB error: {e}")
        return {"dbConnected": False, "users": [], "error": "Database unavailable"}


@router.post("/users/{user_id}/grant-credits")
async def grant_credits_to_user(
    user_id: str,
    payload: GrantCreditsPayload,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    _enforce_admin_access(current_user)
    if payload.amount <= 0:
        raise HTTPException(status_code=400, detail="Credit amount must be positive.")

    res = await db.execute(select(User).where(User.id == user_id))
    target_user = res.scalar_one_or_none()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found.")

    acct_res = await db.execute(select(CreditAccount).where(CreditAccount.user_id == user_id))
    credit_acct = acct_res.scalar_one_or_none()
    if not credit_acct:
        credit_acct = CreditAccount(id=str(uuid.uuid4()), user_id=user_id, balance=0.0)
        db.add(credit_acct)

    current_bal = float(getattr(credit_acct, "balance", 0.0) or 0.0)
    new_balance = round(current_bal + float(payload.amount), 2)
    setattr(credit_acct, "balance", new_balance)

    actor_email = (
        str(getattr(current_user, "email", ""))
        if current_user and getattr(current_user, "email", None)
        else "admin@auraai.internal"
    )
    target_email = str(getattr(target_user, "email", ""))

    db.add(
        CreditLedgerEntry(
            id=str(uuid.uuid4()),
            user_id=user_id,
            amount=float(payload.amount),
            category="admin_grant",
            balance_after=new_balance,
            audit_reason=payload.reason,
        )
    )
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor=actor_email,
            action=f"Credit Grant (+{payload.amount:g})",
            target=target_email,
            details={"reason": payload.reason, "new_balance": new_balance},
        )
    )
    await db.commit()

    return {
        "status": "success",
        "userId": user_id,
        "newBalance": new_balance,
    }


@router.post("/users/{user_id}/toggle-status")
async def toggle_user_status(
    user_id: str,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    _enforce_admin_access(current_user)
    res = await db.execute(select(User).where(User.id == user_id))
    target_user = res.scalar_one_or_none()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found.")

    next_active = not bool(getattr(target_user, "is_active", True))
    setattr(target_user, "is_active", next_active)
    next_status = "active" if next_active else "suspended"

    actor_email = (
        str(getattr(current_user, "email", ""))
        if current_user and getattr(current_user, "email", None)
        else "admin@auraai.internal"
    )
    target_email = str(getattr(target_user, "email", ""))

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor=actor_email,
            action=f"Account {next_status.capitalize()}",
            target=target_email,
            details={"reason": f"Status switched to {next_status} via Admin Console"},
        )
    )
    await db.commit()

    return {"status": "success", "userId": user_id, "userStatus": next_status}


@router.get("/audit-logs")
async def list_audit_logs(db: AsyncSession = Depends(get_db)):
    try:
        logs_res = await db.execute(
            select(AuditLog).order_by(AuditLog.created_at.desc()).limit(50)
        )
        rows = logs_res.scalars().all()
        formatted: List[Dict[str, Any]] = []
        for r in rows:
            details_val = getattr(r, "details", None)
            reason = (
                str(details_val.get("reason", "Administrative update"))
                if isinstance(details_val, dict)
                else str(details_val or "")
            )
            formatted.append(
                {
                    "id": str(getattr(r, "id", "")),
                    "time": _format_relative_time(getattr(r, "created_at", None)),
                    "actor": str(getattr(r, "actor", "")),
                    "action": str(getattr(r, "action", "")),
                    "target": str(getattr(r, "target", None) or "-"),
                    "reason": reason,
                }
            )

        # If no explicit AuditLog rows yet, surface recent CreditLedgerEntry events dynamically
        if not formatted:
            ledger_res = await db.execute(
                select(CreditLedgerEntry).order_by(CreditLedgerEntry.created_at.desc()).limit(25)
            )
            for entry in ledger_res.scalars().all():
                amt = float(getattr(entry, "amount", 0.0) or 0.0)
                sign = "+" if amt > 0 else ""
                formatted.append(
                    {
                        "id": str(getattr(entry, "id", "")),
                        "time": _format_relative_time(getattr(entry, "created_at", None)),
                        "actor": "ledger_engine",
                        "action": f"{getattr(entry, 'category', 'ledger')} ({sign}{amt:g} cr)",
                        "target": str(getattr(entry, "model_id", None) or getattr(entry, "user_id", "")),
                        "reason": str(getattr(entry, "audit_reason", None) or "Platform credit event"),
                    }
                )

        return {"dbConnected": True, "logs": formatted}
    except Exception as e:
        print(f"[AdminLogs] DB error: {e}")
        return {"dbConnected": False, "logs": [], "error": "Database unavailable"}


@router.patch("/models/{model_id}")
async def update_admin_model(
    model_id: str,
    payload: UpdateModelGovernancePayload,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    _enforce_admin_access(current_user)
    actor_email = (
        str(getattr(current_user, "email", ""))
        if current_user and getattr(current_user, "email", None)
        else "admin@auraai.internal"
    )
    try:
        res = await db.execute(select(ModelRegistry).where(ModelRegistry.id == model_id))
        model_row = res.scalar_one_or_none()
        if model_row is not None:
            setattr(model_row, "credits_per_request", payload.creditsPerRequest)
            setattr(model_row, "is_online", payload.isOnline)

        db.add(
            AuditLog(
                id=str(uuid.uuid4()),
                actor=actor_email,
                action=f"Model Updated ({model_id})",
                target=f"{payload.creditsPerRequest} cr/req ({'Online' if payload.isOnline else 'Disabled'})",
                details={"reason": "Admin Console pricing/availability adjustment"},
            )
        )
        await db.commit()
    except Exception as e:
        print(f"[AdminModelUpdate] DB persistence note: {e}")

    return {
        "status": "success",
        "modelId": model_id,
        "creditsPerRequest": payload.creditsPerRequest,
        "isOnline": payload.isOnline,
    }
