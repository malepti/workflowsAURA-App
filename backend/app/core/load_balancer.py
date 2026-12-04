import json
import os
import time
from dataclasses import dataclass, field
from typing import Any, AsyncIterator, Dict, List, Optional, Tuple

import httpx

from app.core.config import settings
from app.core.redis_client import redis_client

try:
    from google import genai
except ImportError:
    genai = None


TRANSIENT_MARKERS = (
    "404",
    "429",
    "500",
    "502",
    "503",
    "504",
    "NOT_FOUND",
    "UNAVAILABLE",
    "OVERLOADED",
    "CAPACITY",
    "RESOURCE_EXHAUSTED",
    "TIMEOUT",
    "DEADLINE_EXCEEDED",
)


@dataclass
class EndpointHealth:
    endpoint_id: str
    provider: str
    consecutive_failures: int = 0
    open_until: float = 0.0
    latency_ewma_ms: float = 0.0
    total_requests: int = 0
    total_failures: int = 0
    last_error: Optional[str] = None

    def state(self, now: Optional[float] = None) -> str:
        now = now or time.time()
        if self.open_until > now:
            return "OPEN"
        if self.open_until > 0 and self.open_until <= now:
            return "HALF_OPEN"
        return "CLOSED"


class LLMLoadBalancer:
    """
    Application-level LLM Load Balancer & Circuit Breaker.
    - Distributes Ollama requests across configured OLLAMA_NODES (comma-separated URLs)
      or settings.OLLAMA_BASE_URL using health + EWMA latency scoring.
    - Routes Gemini requests across healthy model candidates and falls back transparently
      to another model or local Ollama when a 503/429/timeout occurs.
    - Persists tripped circuits in Redis (cb:llm:<endpoint_id>) with in-memory fallback.
    """

    def __init__(self, failure_threshold: int = 3, cooldown_seconds: int = 60) -> None:
        self.failure_threshold = failure_threshold
        self.cooldown_seconds = cooldown_seconds
        self._health: Dict[str, EndpointHealth] = {}
        self.stats = {
            "dispatched": 0,
            "failovers": 0,
        }

    def get_ollama_nodes(self) -> List[str]:
        raw_nodes = os.getenv("OLLAMA_NODES", "") or getattr(settings, "OLLAMA_NODES", "")
        if raw_nodes:
            nodes = [n.strip().rstrip("/") for n in raw_nodes.split(",") if n.strip()]
            if nodes:
                return nodes
        return [settings.OLLAMA_BASE_URL.rstrip("/")]

    def get_vllm_nodes(self) -> List[str]:
        raw_nodes = os.getenv("VLLM_NODES", "") or getattr(settings, "VLLM_NODES", "")
        if not raw_nodes:
            return []
        return [n.strip().rstrip("/") for n in raw_nodes.split(",") if n.strip()]

    def _get_entry(self, endpoint_id: str, provider: str) -> EndpointHealth:
        if endpoint_id not in self._health:
            self._health[endpoint_id] = EndpointHealth(endpoint_id=endpoint_id, provider=provider)
        return self._health[endpoint_id]

    async def is_available(self, endpoint_id: str, provider: str) -> bool:
        entry = self._get_entry(endpoint_id, provider)
        now = time.time()
        if entry.open_until > now:
            return False

        # Sync open state from Redis across multi-worker deployments
        try:
            open_until_raw = await redis_client.get(f"cb:llm:{endpoint_id}")
            if open_until_raw:
                open_until_ts = float(open_until_raw)
                if open_until_ts > now:
                    entry.open_until = open_until_ts
                    return False
        except Exception:
            pass
        return True

    async def record_success(self, endpoint_id: str, provider: str, latency_ms: float) -> None:
        entry = self._get_entry(endpoint_id, provider)
        entry.total_requests += 1
        entry.consecutive_failures = 0
        entry.open_until = 0.0
        entry.last_error = None
        if entry.latency_ewma_ms == 0.0:
            entry.latency_ewma_ms = round(latency_ms, 2)
        else:
            entry.latency_ewma_ms = round(0.7 * entry.latency_ewma_ms + 0.3 * latency_ms, 2)

        try:
            await redis_client.delete(f"cb:llm:{endpoint_id}")
        except Exception:
            pass

    async def record_failure(self, endpoint_id: str, provider: str, error_msg: str) -> bool:
        """
        Records a failure and opens the circuit if threshold is reached.
        Returns True if the error is considered transient / failover-eligible.
        """
        entry = self._get_entry(endpoint_id, provider)
        entry.total_requests += 1
        entry.total_failures += 1
        entry.consecutive_failures += 1
        entry.last_error = error_msg[:240]

        upper = error_msg.upper()
        is_transient = any(marker in upper for marker in TRANSIENT_MARKERS) or "CONNECT" in upper

        if entry.consecutive_failures >= self.failure_threshold:
            open_until = time.time() + self.cooldown_seconds
            entry.open_until = open_until
            try:
                await redis_client.set(f"cb:llm:{endpoint_id}", str(open_until), ex=self.cooldown_seconds)
            except Exception:
                pass

        return is_transient

    async def _rank_nodes(self, provider: str, nodes: List[str]) -> List[str]:
        healthy: List[Tuple[float, str]] = []
        degraded: List[str] = []

        for url in nodes:
            eid = f"{provider}:{url}"
            if await self.is_available(eid, provider):
                entry = self._get_entry(eid, provider)
                score = entry.latency_ewma_ms + (entry.consecutive_failures * 250.0)
                healthy.append((score, url))
            else:
                degraded.append(url)

        healthy.sort(key=lambda item: item[0])
        ordered = [url for _, url in healthy]
        # Keep degraded nodes at the tail only if all circuits are open (last-resort probe)
        return ordered if ordered else degraded

    async def rank_ollama_nodes(self) -> List[str]:
        return await self._rank_nodes("ollama", self.get_ollama_nodes())

    async def rank_vllm_nodes(self) -> List[str]:
        return await self._rank_nodes("vllm", self.get_vllm_nodes())

    async def resolve_ollama_tag(self, base_url: str, requested_model: str) -> str:
        target_model = "qwen2.5-coder:3b"
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                tags_res = await client.get(f"{base_url.rstrip('/')}/api/tags")
                if tags_res.status_code == 200:
                    installed = [str(m.get("name", "")) for m in tags_res.json().get("models", [])]
                    req_l = (requested_model or "").lower()
                    if any("auraai" in m.lower() for m in installed):
                        target_model = next(m for m in installed if "auraai" in m.lower())
                    elif "qwen2.5-coder:32b" in installed and ("32b" in req_l or "32" in req_l):
                        target_model = "qwen2.5-coder:32b"
                    elif "qwen2.5-coder:3b" in installed:
                        target_model = "qwen2.5-coder:3b"
                    elif "llama3" in installed:
                        target_model = "llama3"
                    elif installed:
                        target_model = installed[0]
        except Exception:
            pass
        return target_model

    async def stream_ollama(
        self, requested_model: str, prompt: str, timeout_sec: float = 120.0
    ) -> AsyncIterator[str]:
        nodes = await self.rank_ollama_nodes()
        last_error = "No Ollama nodes configured"

        for idx, base_url in enumerate(nodes):
            if idx > 0:
                self.stats["failovers"] += 1
            eid = f"ollama:{base_url}"
            self.stats["dispatched"] += 1
            started = time.perf_counter()
            emitted_any = False

            try:
                target_tag = await self.resolve_ollama_tag(base_url, requested_model)
                async with httpx.AsyncClient() as client:
                    req_body = {"model": target_tag, "prompt": prompt, "stream": True}
                    async with client.stream(
                        "POST",
                        f"{base_url.rstrip('/')}/api/generate",
                        json=req_body,
                        timeout=timeout_sec,
                    ) as resp:
                        if resp.status_code != 200:
                            err = f"Ollama status {resp.status_code} on {base_url}"
                            await self.record_failure(eid, "ollama", err)
                            last_error = err
                            continue

                        async for line in resp.aiter_lines():
                            if not line:
                                continue
                            data = json.loads(line)
                            piece = data.get("response", "")
                            if piece:
                                emitted_any = True
                                yield piece

                await self.record_success(eid, "ollama", (time.perf_counter() - started) * 1000)
                return
            except Exception as exc:
                last_error = f"{type(exc).__name__}: {exc}"
                await self.record_failure(eid, "ollama", last_error)
                if emitted_any:
                    # Do not mix partial streams from two backends
                    raise RuntimeError(last_error)

        raise RuntimeError(f"All Ollama workers failed: {last_error}")

    def _vllm_headers(self) -> Dict[str, str]:
        headers = {"Content-Type": "application/json"}
        api_key = os.getenv("VLLM_API_KEY", "") or getattr(settings, "VLLM_API_KEY", None) or ""
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        return headers

    def _resolve_vllm_model(self, requested_model: str) -> str:
        env_model = os.getenv("VLLM_MODEL", "") or getattr(settings, "VLLM_MODEL", "")
        if env_model:
            return env_model
        req_l = (requested_model or "").lower()
        if "gemini" in req_l or not requested_model or req_l == "auraai":
            return "Qwen/Qwen2.5-7B-Instruct"
        return requested_model

    async def stream_vllm(
        self, requested_model: str, prompt: str, timeout_sec: float = 120.0
    ) -> AsyncIterator[str]:
        nodes = await self.rank_vllm_nodes()
        if not nodes:
            raise RuntimeError("No VLLM_NODES configured.")
        last_error = "No vLLM workers available"
        model_id = self._resolve_vllm_model(requested_model)

        for idx, base_url in enumerate(nodes):
            if idx > 0:
                self.stats["failovers"] += 1
            eid = f"vllm:{base_url}"
            self.stats["dispatched"] += 1
            started = time.perf_counter()
            emitted_any = False

            try:
                async with httpx.AsyncClient() as client:
                    req_body = {
                        "model": model_id,
                        "messages": [{"role": "user", "content": prompt}],
                        "stream": True,
                    }
                    async with client.stream(
                        "POST",
                        f"{base_url.rstrip('/')}/v1/chat/completions",
                        headers=self._vllm_headers(),
                        json=req_body,
                        timeout=timeout_sec,
                    ) as resp:
                        if resp.status_code != 200:
                            err = f"vLLM status {resp.status_code} on {base_url}"
                            await self.record_failure(eid, "vllm", err)
                            last_error = err
                            continue

                        async for line in resp.aiter_lines():
                            if not line or not line.startswith("data:"):
                                continue
                            data_str = line[5:].strip()
                            if data_str == "[DONE]":
                                break
                            data = json.loads(data_str)
                            delta = ((data.get("choices") or [{}])[0].get("delta") or {}).get("content", "")
                            if delta:
                                emitted_any = True
                                yield delta

                await self.record_success(eid, "vllm", (time.perf_counter() - started) * 1000)
                return
            except Exception as exc:
                last_error = f"{type(exc).__name__}: {exc}"
                await self.record_failure(eid, "vllm", last_error)
                if emitted_any:
                    raise RuntimeError(last_error)

        raise RuntimeError(f"All vLLM workers failed: {last_error}")

    async def stream_local_with_failover(
        self, requested_model: str, prompt: str, timeout_sec: float = 120.0
    ) -> AsyncIterator[str]:
        """
        Routes self-hosted / local inference through VLLM_NODES first (if configured),
        failing over transparently to healthy OLLAMA_NODES.
        """
        if self.get_vllm_nodes():
            try:
                async for piece in self.stream_vllm(requested_model, prompt, timeout_sec=timeout_sec):
                    yield piece
                return
            except Exception:
                self.stats["failovers"] += 1
        async for piece in self.stream_ollama(requested_model, prompt, timeout_sec=timeout_sec):
            yield piece

    async def _generate_vllm(
        self,
        prompt: str,
        requested_model: str = "auraai",
        timeout_sec: float = 45.0,
        as_json: bool = False,
    ) -> Optional[str]:
        nodes = await self.rank_vllm_nodes()
        if not nodes:
            return None
        model_id = self._resolve_vllm_model(requested_model)
        for base_url in nodes:
            eid = f"vllm:{base_url}"
            self.stats["dispatched"] += 1
            started = time.perf_counter()
            try:
                body: Dict[str, Any] = {
                    "model": model_id,
                    "messages": [{"role": "user", "content": prompt}],
                    "stream": False,
                    "temperature": 0.1 if as_json else 0.25,
                }
                async with httpx.AsyncClient(timeout=timeout_sec) as http_client:
                    resp = await http_client.post(
                        f"{base_url.rstrip('/')}/v1/chat/completions",
                        headers=self._vllm_headers(),
                        json=body,
                    )
                    if resp.status_code == 200:
                        await self.record_success(eid, "vllm", (time.perf_counter() - started) * 1000)
                        content = (((resp.json().get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
                        if content:
                            return content
                    else:
                        await self.record_failure(eid, "vllm", f"HTTP {resp.status_code}")
            except Exception as exc:
                await self.record_failure(eid, "vllm", str(exc))
                continue
        return None

    async def stream_gemini_with_failover(
        self,
        api_key: str,
        requested_model: str,
        contents: Any,
        fallback_ollama_prompt: Optional[str] = None,
    ) -> AsyncIterator[Tuple[str, str]]:
        """
        Streams from ranked Gemini model pool; skips OPEN circuits and automatically
        fails over on transient errors (404/429/503). If all Gemini candidates fail
        and fallback_ollama_prompt is provided, seamlessly fails over to local Ollama.
        Yields: (event_type, text_or_model_info) where event_type is "chunk" | "failover".
        """
        candidates = []
        for candidate in [
            requested_model,
            "gemini-2.5-flash",
            "gemini-flash-latest",
            "gemini-flash-lite-latest",
            "gemini-2.0-flash",
        ]:
            if candidate and candidate not in candidates:
                candidates.append(candidate)

        if genai is not None and api_key:
            client = genai.Client(api_key=api_key)
            first_attempt = True
            for model_name in candidates:
                eid = f"gemini:{model_name}"
                if not await self.is_available(eid, "gemini"):
                    continue

                if not first_attempt:
                    self.stats["failovers"] += 1
                    yield ("failover", f"[LoadBalancer] Switched to healthy Gemini endpoint `{model_name}`.\n\n")
                first_attempt = False

                self.stats["dispatched"] += 1
                started = time.perf_counter()
                emitted_any = False

                try:
                    response = await client.aio.models.generate_content_stream(
                        model=model_name,
                        contents=contents,
                    )
                    async for chunk in response:
                        text = None
                        try:
                            text = chunk.text
                        except Exception:
                            text = None
                        if text:
                            emitted_any = True
                            yield ("chunk", text)
                    await self.record_success(eid, "gemini", (time.perf_counter() - started) * 1000)
                    return
                except Exception as exc:
                    is_transient = await self.record_failure(eid, "gemini", str(exc))
                    if emitted_any:
                        raise
                    if not is_transient:
                        raise

        # Final resilience layer: vLLM cluster (when VLLM_NODES set), then local Ollama failover
        if fallback_ollama_prompt:
            if self.get_vllm_nodes():
                try:
                    self.stats["failovers"] += 1
                    yield ("failover", "[LoadBalancer Failover -> vLLM Inference Cluster]\n\n")
                    async for piece in self.stream_vllm("auraai", fallback_ollama_prompt):
                        yield ("chunk", piece)
                    return
                except Exception:
                    pass
            self.stats["failovers"] += 1
            yield ("failover", "[LoadBalancer Failover -> Local Ollama Engine]\n\n")
            async for piece in self.stream_ollama("auraai", fallback_ollama_prompt):
                yield ("chunk", piece)
            return

        raise RuntimeError("All Gemini endpoints unavailable and no fallback engine succeeded.")

    async def generate_json_with_failover(
        self,
        gemini_api_key: Optional[str],
        preferred_models: List[str],
        prompt: str,
        ollama_model: str = "auraai",
        timeout_sec: float = 45.0,
        as_json: bool = True,
    ) -> Optional[str]:
        """
        Unary (non-streaming) failover execution used by CodeReviewAgent and Document RAG.
        """
        if gemini_api_key and genai is not None:
            client = genai.Client(api_key=gemini_api_key)
            for idx, model_name in enumerate(preferred_models):
                eid = f"gemini:{model_name}"
                if not await self.is_available(eid, "gemini"):
                    continue
                if idx > 0:
                    self.stats["failovers"] += 1
                self.stats["dispatched"] += 1
                started = time.perf_counter()
                try:
                    resp = await client.aio.models.generate_content(
                        model=model_name,
                        contents=prompt,
                    )
                    await self.record_success(eid, "gemini", (time.perf_counter() - started) * 1000)
                    if resp and resp.text:
                        return resp.text
                except Exception as exc:
                    await self.record_failure(eid, "gemini", str(exc))
                    continue

        # Fallback to vLLM GPU cluster (if configured) then Ollama nodes
        if self.get_vllm_nodes():
            self.stats["failovers"] += 1
            vllm_out = await self._generate_vllm(
                prompt=prompt,
                requested_model=preferred_models[0] if preferred_models else "auraai",
                timeout_sec=timeout_sec,
                as_json=as_json,
            )
            if vllm_out:
                return vllm_out

        nodes = await self.rank_ollama_nodes()
        for base_url in nodes:
            eid = f"ollama:{base_url}"
            self.stats["failovers"] += 1
            self.stats["dispatched"] += 1
            started = time.perf_counter()
            try:
                async with httpx.AsyncClient(timeout=timeout_sec) as http_client:
                    ollama_payload: Dict[str, Any] = {
                        "model": ollama_model,
                        "prompt": prompt,
                        "stream": False,
                        "options": {"temperature": 0.1 if as_json else 0.25},
                    }
                    if as_json:
                        ollama_payload["format"] = "json"
                    resp = await http_client.post(
                        f"{base_url.rstrip('/')}/api/generate",
                        json=ollama_payload,
                    )
                    if resp.status_code == 200:
                        await self.record_success(eid, "ollama", (time.perf_counter() - started) * 1000)
                        raw_text = resp.json().get("response", "").strip()
                        if raw_text:
                            return raw_text
                    else:
                        await self.record_failure(eid, "ollama", f"HTTP {resp.status_code}")
            except Exception as exc:
                await self.record_failure(eid, "ollama", str(exc))
                continue

        return None

    def get_status(self) -> Dict[str, Any]:
        now = time.time()
        endpoints = []
        for entry in self._health.values():
            endpoints.append({
                "endpoint_id": entry.endpoint_id,
                "provider": entry.provider,
                "state": entry.state(now),
                "latency_ewma_ms": entry.latency_ewma_ms,
                "consecutive_failures": entry.consecutive_failures,
                "total_requests": entry.total_requests,
                "total_failures": entry.total_failures,
                "last_error": entry.last_error,
            })

        return {
            "enabled": True,
            "ollama_nodes": self.get_ollama_nodes(),
            "vllm_nodes": self.get_vllm_nodes(),
            "failure_threshold": self.failure_threshold,
            "cooldown_seconds": self.cooldown_seconds,
            "dispatched": self.stats["dispatched"],
            "failovers": self.stats["failovers"],
            "endpoints": endpoints,
        }


llm_load_balancer = LLMLoadBalancer()
