import asyncio
import hashlib
import os
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from typing import Deque, Dict, Optional, Tuple

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.redis_client import redis_client


@dataclass(frozen=True)
class RateLimitRule:
    bucket: str
    limit: int
    window_seconds: int
    key_mode: str = "identity"  # "ip" | "identity" | "both"


# Exempt read-only status/discovery routes from rate limiting.
# Mutating microservice routes (/langflow/deduct-credits, /presentation/sync-model)
# use a generous dedicated 'microservice_sync' bucket below instead of bypassing limits.
EXEMPT_PATHS = {
    "/api/v1/health",
    "/api/v1/gateway/status",
    "/api/v1/models",
    "/api/v1/credits/balance",
    "/api/v1/langflow/health",
    "/api/v1/langflow/flows",
    "/api/v1/presentation/status",
    "/docs",
    "/redoc",
    "/openapi.json",
}


class SlidingWindowRateLimiter:
    """
    Distributed sliding-window rate limiter backed by Redis Sorted Sets
    with an asyncio-safe in-memory fallback when Redis is unavailable.
    """

    def __init__(self) -> None:
        self._local_windows: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()
        self.stats = {
            "total_checked": 0,
            "total_allowed": 0,
            "total_blocked": 0,
            "by_bucket": defaultdict(lambda: {"allowed": 0, "blocked": 0}),
        }

    def match_rule(self, path: str, method: str, is_authenticated: bool) -> Optional[RateLimitRule]:
        if method == "OPTIONS":
            return None

        clean_path = path.rstrip("/") or "/"
        if clean_path in EXEMPT_PATHS:
            return None

        if clean_path in ("/api/v1/langflow/deduct-credits", "/api/v1/presentation/sync-model", "/api/v1/presentation/deduct-tokens"):
            return RateLimitRule(
                bucket="microservice_sync",
                limit=120,
                window_seconds=60,
                key_mode="identity",
            )

        if clean_path.startswith("/api/v1/auth/login") or clean_path.startswith("/api/v1/auth/signup"):
            return RateLimitRule(bucket="auth_strict", limit=15, window_seconds=60, key_mode="ip")

        if clean_path.startswith("/api/v1/code/execute"):
            return RateLimitRule(
                bucket="code_sandbox",
                limit=15 if is_authenticated else 8,
                window_seconds=60,
                key_mode="both",
            )

        if clean_path.startswith((
            "/api/v1/chat/stream",
            "/api/v1/chat/hitl-resume",
            "/v1/chat/completions",
            "/api/v1/openai/chat/completions",
            "/api/v1/code-review/analyze",
            "/api/v1/code-review/audit-branch",
            "/api/v1/workflows/generate",
            "/api/v1/presentation/generate",
        )):
            return RateLimitRule(
                bucket="ai_inference",
                limit=60 if is_authenticated else 25,
                window_seconds=60,
                key_mode="identity",
            )

        return RateLimitRule(
            bucket="api_general",
            limit=180 if is_authenticated else 90,
            window_seconds=60,
            key_mode="identity",
        )

    async def resolve_identity(self, request: Request) -> Tuple[str, bool, str]:
        """
        Lightweight identity resolver: extracts client IP and checks Bearer token
        or sk-aura API key without touching PostgreSQL.
        Returns: (identity_key, is_authenticated, client_ip)
        """
        trust_proxy = os.getenv("TRUST_PROXY_HEADERS", "false").strip().lower() in ("1", "true", "yes")
        forwarded_for = request.headers.get("x-forwarded-for", "") if trust_proxy else ""
        client_ip = (
            forwarded_for.split(",")[0].strip()
            if forwarded_for
            else (request.client.host if request.client else "127.0.0.1")
        )

        auth_header = request.headers.get("authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
            if token:
                if token.startswith("sk-aura-") and len(token) >= 16:
                    digest = hashlib.sha256(token.encode("utf-8")).hexdigest()[:16]
                    return f"apikey:{digest}", True, client_ip

                try:
                    user_id = await redis_client.get(f"session:{token}")
                    if user_id:
                        return f"user:{user_id}", True, client_ip
                except Exception:
                    pass

                # Unverified Bearer tokens do not receive elevated authenticated rate limits
                return f"ip:{client_ip}", False, client_ip

        return f"ip:{client_ip}", False, client_ip

    async def check_and_record(
        self, subject_key: str, rule: RateLimitRule
    ) -> Tuple[bool, int, int, int]:
        """
        Checks sliding window quota and records request timestamp if allowed.
        Returns: (allowed, remaining, reset_epoch, retry_after_seconds)
        """
        now = time.time()
        window_start = now - rule.window_seconds
        redis_key = f"rl:{rule.bucket}:{subject_key}"

        self.stats["total_checked"] += 1

        # 1. Try distributed Redis sorted-set sliding window
        client = getattr(redis_client, "_client", None)
        if client is not None:
            try:
                member = f"{now:.6f}:{id(subject_key)}:{self.stats['total_checked']}"
                pipe = client.pipeline(transaction=True)
                pipe.zremrangebyscore(redis_key, 0, window_start)
                pipe.zcard(redis_key)
                results = await pipe.execute()
                current_count = int(results[1])

                if current_count >= rule.limit:
                    oldest = await client.zrange(redis_key, 0, 0, withscores=True)
                    oldest_ts = float(oldest[0][1]) if oldest else now
                    retry_after = max(1, int((oldest_ts + rule.window_seconds) - now) + 1)
                    reset_epoch = int(oldest_ts + rule.window_seconds)
                    self._record_stat(rule.bucket, allowed=False)
                    return False, 0, reset_epoch, retry_after

                pipe_add = client.pipeline(transaction=True)
                pipe_add.zadd(redis_key, {member: now})
                pipe_add.expire(redis_key, rule.window_seconds + 5)
                await pipe_add.execute()

                remaining = max(0, rule.limit - (current_count + 1))
                reset_epoch = int(now + rule.window_seconds)
                self._record_stat(rule.bucket, allowed=True)
                return True, remaining, reset_epoch, 0
            except Exception:
                # Fall through transparently to local sliding window
                pass

        # 2. Thread/asyncio-safe local fallback sliding window
        async with self._lock:
            dq = self._local_windows[redis_key]
            while dq and dq[0] <= window_start:
                dq.popleft()

            if len(dq) >= rule.limit:
                oldest_ts = dq[0]
                retry_after = max(1, int((oldest_ts + rule.window_seconds) - now) + 1)
                reset_epoch = int(oldest_ts + rule.window_seconds)
                self._record_stat(rule.bucket, allowed=False)
                return False, 0, reset_epoch, retry_after

            dq.append(now)
            remaining = max(0, rule.limit - len(dq))
            reset_epoch = int(now + rule.window_seconds)
            self._record_stat(rule.bucket, allowed=True)
            return True, remaining, reset_epoch, 0

    def _record_stat(self, bucket: str, allowed: bool) -> None:
        if allowed:
            self.stats["total_allowed"] += 1
            self.stats["by_bucket"][bucket]["allowed"] += 1
        else:
            self.stats["total_blocked"] += 1
            self.stats["by_bucket"][bucket]["blocked"] += 1

    def get_status(self) -> Dict[str, object]:
        return {
            "enabled": True,
            "backend": "redis_sliding_window" if getattr(redis_client, "_client", None) else "memory_fallback",
            "total_checked": self.stats["total_checked"],
            "total_allowed": self.stats["total_allowed"],
            "total_blocked": self.stats["total_blocked"],
            "buckets": {k: dict(v) for k, v in self.stats["by_bucket"].items()},
        }


rate_limiter = SlidingWindowRateLimiter()


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        identity, is_authenticated, client_ip = await rate_limiter.resolve_identity(request)
        rule = rate_limiter.match_rule(request.url.path, request.method, is_authenticated)
        if rule is None:
            return await call_next(request)

        if rule.key_mode == "ip":
            subject = f"ip:{client_ip}"
        elif rule.key_mode == "both":
            subject = f"{identity}:ip:{client_ip}"
        else:
            subject = identity

        allowed, remaining, reset_epoch, retry_after = await rate_limiter.check_and_record(subject, rule)
        headers = {
            "X-RateLimit-Limit": str(rule.limit),
            "X-RateLimit-Remaining": str(remaining),
            "X-RateLimit-Reset": str(reset_epoch),
            "X-RateLimit-Bucket": rule.bucket,
        }

        if not allowed:
            headers["Retry-After"] = str(retry_after)
            return JSONResponse(
                status_code=429,
                content={
                    "detail": f"Rate limit exceeded for '{rule.bucket}'. Please retry in {retry_after}s.",
                    "bucket": rule.bucket,
                    "retry_after_seconds": retry_after,
                },
                headers=headers,
            )

        response = await call_next(request)
        for k, v in headers.items():
            response.headers[k] = v
        return response
