import json
import os
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncGenerator, Dict, List, Optional, Tuple

import httpx

from app.core.redis_client import redis_client
from app.core.security import decrypt_key, encrypt_key, mask_api_key
from app.core.url_guard import validate_external_url
from app.services.image_gen import _http_request_with_ipv4_fallback


BYOK_PROVIDERS: Dict[str, Dict[str, Any]] = {
    "openai": {
        "id": "openai",
        "name": "OpenAI",
        "modelsHint": "GPT-4o, GPT-4.1, o3-mini",
        "placeholder": "sk-proj-...",
        "protocol": "openai_compat",
        "baseUrl": "https://api.openai.com/v1",
        "testPath": "/models",
        "defaultModel": "gpt-4o",
        "associatedModelCount": 4,
        "docsUrl": "https://platform.openai.com/api-keys",
    },
    "google": {
        "id": "google",
        "name": "Google Gemini",
        "modelsHint": "Gemini 2.5 Flash, Gemini 2.5 Pro",
        "placeholder": "AIzaSy...",
        "protocol": "google",
        "baseUrl": "https://generativelanguage.googleapis.com/v1beta",
        "testPath": "/models",
        "defaultModel": "gemini-2.5-flash",
        "associatedModelCount": 3,
        "docsUrl": "https://aistudio.google.com/apikey",
    },
    "anthropic": {
        "id": "anthropic",
        "name": "Anthropic (Claude)",
        "modelsHint": "Claude 3.7 Sonnet, Claude 3.5 Haiku",
        "placeholder": "sk-ant-api03-...",
        "protocol": "anthropic",
        "baseUrl": "https://api.anthropic.com/v1",
        "testPath": "/models",
        "defaultModel": "claude-3-5-sonnet-latest",
        "associatedModelCount": 3,
        "docsUrl": "https://console.anthropic.com/settings/keys",
    },
    "huggingface": {
        "id": "huggingface",
        "name": "Hugging Face",
        "modelsHint": "Qwen 2.5, Llama 3.3, DeepSeek R1 via HF Router",
        "placeholder": "hf_...",
        "protocol": "openai_compat",
        "baseUrl": "https://router.huggingface.co/v1",
        "testUrl": "https://huggingface.co/api/whoami-v2",
        "defaultModel": "Qwen/Qwen2.5-72B-Instruct",
        "associatedModelCount": 3,
        "docsUrl": "https://huggingface.co/settings/tokens",
    },
    "xai": {
        "id": "xai",
        "name": "xAI (Grok)",
        "modelsHint": "Grok 3, Grok 3 Mini, Grok 2",
        "placeholder": "xai-...",
        "protocol": "openai_compat",
        "baseUrl": "https://api.x.ai/v1",
        "testPath": "/models",
        "defaultModel": "grok-3-mini",
        "associatedModelCount": 2,
        "docsUrl": "https://console.x.ai",
    },
    "deepseek": {
        "id": "deepseek",
        "name": "DeepSeek",
        "modelsHint": "DeepSeek Chat (V3), DeepSeek Reasoner (R1)",
        "placeholder": "sk-...",
        "protocol": "openai_compat",
        "baseUrl": "https://api.deepseek.com/v1",
        "testPath": "/models",
        "defaultModel": "deepseek-chat",
        "associatedModelCount": 2,
        "docsUrl": "https://platform.deepseek.com/api_keys",
    },
    "groq": {
        "id": "groq",
        "name": "Groq",
        "modelsHint": "Llama 3.3 70B, Mixtral, DeepSeek R1 Distill",
        "placeholder": "gsk_...",
        "protocol": "openai_compat",
        "baseUrl": "https://api.groq.com/openai/v1",
        "testPath": "/models",
        "defaultModel": "llama-3.3-70b-versatile",
        "associatedModelCount": 2,
        "docsUrl": "https://console.groq.com/keys",
    },
    "openrouter": {
        "id": "openrouter",
        "name": "OpenRouter",
        "modelsHint": "200+ Models (Claude, GPT, DeepSeek, Gemini)",
        "placeholder": "sk-or-v1-...",
        "protocol": "openai_compat",
        "baseUrl": "https://openrouter.ai/api/v1",
        "testPath": "/auth/key",
        "defaultModel": "openrouter/auto",
        "associatedModelCount": 3,
        "docsUrl": "https://openrouter.ai/workspaces/default/keys",
    },
    "mistral": {
        "id": "mistral",
        "name": "Mistral AI",
        "modelsHint": "Mistral Large, Codestral, Mistral Nemo",
        "placeholder": "...",
        "protocol": "openai_compat",
        "baseUrl": "https://api.mistral.ai/v1",
        "testPath": "/models",
        "defaultModel": "mistral-large-latest",
        "associatedModelCount": 3,
        "docsUrl": "https://console.mistral.ai/api-keys",
    },
    "together": {
        "id": "together",
        "name": "Together AI",
        "modelsHint": "Llama 3.3 70B Turbo, Qwen 2.5 72B",
        "placeholder": "tgp_v1_...",
        "protocol": "openai_compat",
        "baseUrl": "https://api.together.xyz/v1",
        "testPath": "/models",
        "defaultModel": "meta-llama/Llama-3.3-70B-Instruct-Turbo",
        "associatedModelCount": 2,
        "docsUrl": "https://api.together.ai/settings/api-keys",
    },
    "cohere": {
        "id": "cohere",
        "name": "Cohere",
        "modelsHint": "Command A, Command R+",
        "placeholder": "...",
        "protocol": "cohere",
        "baseUrl": "https://api.cohere.com",
        "testPath": "/v1/models",
        "defaultModel": "command-a-03-2025",
        "associatedModelCount": 2,
        "docsUrl": "https://dashboard.cohere.com/api-keys",
    },
    "perplexity": {
        "id": "perplexity",
        "name": "Perplexity",
        "modelsHint": "Sonar Pro, Sonar Reasoning",
        "placeholder": "pplx-...",
        "protocol": "openai_compat",
        "baseUrl": "https://api.perplexity.ai",
        "testPath": "",
        "defaultModel": "sonar",
        "associatedModelCount": 2,
        "docsUrl": "https://www.perplexity.ai/settings/api",
    },
    "custom": {
        "id": "custom",
        "name": "Custom OpenAI-Compatible",
        "modelsHint": "Any OpenAI /v1 Endpoint (vLLM, LiteLLM, Azure Proxy)",
        "placeholder": "sk-...",
        "protocol": "openai_compat",
        "baseUrl": "",
        "testPath": "/models",
        "defaultModel": "default",
        "associatedModelCount": 1,
        "docsUrl": "",
    },
}


_VAULT_FILE = Path(__file__).resolve().parents[2] / "data" / ".byok_vault.json"


def _redis_key(user_id: str) -> str:
    safe_uid = (user_id or "guest_user_default").strip() or "guest_user_default"
    return f"byok:keys:{safe_uid}"


def _read_file_vault() -> Dict[str, Any]:
    try:
        if _VAULT_FILE.exists():
            raw = _VAULT_FILE.read_text(encoding="utf-8")
            data = json.loads(raw)
            if isinstance(data, dict):
                return data
    except Exception:
        pass
    return {}


def _write_file_vault(data: Dict[str, Any]) -> None:
    try:
        _VAULT_FILE.parent.mkdir(parents=True, exist_ok=True)
        _VAULT_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")
    except Exception as exc:
        print(f"[byok_store] file vault write warning: {exc}")


async def _load_user_records(user_id: str) -> List[Dict[str, Any]]:
    rkey = _redis_key(user_id)
    try:
        raw = await redis_client.get(rkey)
        if raw:
            parsed = json.loads(raw)
            if isinstance(parsed, list):
                return parsed
    except Exception:
        pass

    vault = _read_file_vault()
    records = vault.get(user_id)
    if isinstance(records, list):
        try:
            await redis_client.set(rkey, json.dumps(records))
        except Exception:
            pass
        return records
    return []


async def _save_user_records(user_id: str, records: List[Dict[str, Any]]) -> None:
    rkey = _redis_key(user_id)
    try:
        await redis_client.set(rkey, json.dumps(records))
    except Exception as exc:
        print(f"[byok_store] redis save warning: {exc}")

    vault = _read_file_vault()
    vault[user_id] = records
    _write_file_vault(vault)


def _to_public_record(rec: Dict[str, Any]) -> Dict[str, Any]:
    provider_id = rec.get("provider", "custom")
    meta = BYOK_PROVIDERS.get(provider_id, BYOK_PROVIDERS["custom"])
    return {
        "id": rec.get("id"),
        "provider": provider_id,
        "providerName": rec.get("providerName") or meta["name"],
        "keyMasked": rec.get("keyMasked", "****"),
        "displayName": rec.get("displayName") or f"{meta['name']} Key",
        "baseUrl": rec.get("baseUrl") or meta["baseUrl"],
        "defaultModel": rec.get("defaultModel") or meta["defaultModel"],
        "isActive": bool(rec.get("isActive", True)),
        "isValid": bool(rec.get("isValid", True)),
        "lastTestedAt": rec.get("lastTestedAt") or "Just now",
        "associatedModelCount": int(rec.get("associatedModelCount") or meta["associatedModelCount"]),
        "createdAt": rec.get("createdAt") or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
    }


def list_supported_providers() -> List[Dict[str, Any]]:
    return [
        {
            "id": p["id"],
            "name": p["name"],
            "modelsHint": p["modelsHint"],
            "placeholder": p["placeholder"],
            "baseUrl": p["baseUrl"],
            "defaultModel": p["defaultModel"],
            "docsUrl": p["docsUrl"],
            "requiresBaseUrl": p["id"] == "custom",
        }
        for p in BYOK_PROVIDERS.values()
    ]


async def probe_byok_provider(
    provider: str,
    api_key: str,
    base_url: str = "",
) -> Tuple[bool, str]:
    """
    Validates an external provider API key against the provider's lightweight metadata endpoint.
    Returns (is_valid, human_readable_message).
    """
    provider_id = (provider or "openai").strip().lower()
    meta = BYOK_PROVIDERS.get(provider_id)
    if not meta:
        return False, f"Unsupported provider '{provider_id}'."

    clean_key = (api_key or "").strip()
    if len(clean_key) < 6:
        return False, "API key looks too short."

    resolved_base = (base_url or meta["baseUrl"] or "").strip().rstrip("/")
    if not resolved_base:
        return False, "Base URL is required for custom OpenAI-compatible endpoints."
    try:
        resolved_base = validate_external_url(resolved_base)
    except ValueError as url_err:
        return False, f"Invalid endpoint URL: {url_err}"

    test_url = meta.get("testUrl")
    if not test_url:
        test_path = meta.get("testPath", "")
        if not test_path:
            # Providers without a free GET /models check (e.g. Perplexity)
            if provider_id == "perplexity" and not clean_key.startswith("pplx-"):
                return True, "Perplexity key stored (keys usually start with pplx-)."
            return True, f"{meta['name']} key stored and ready for live chat calls."
        test_url = f"{resolved_base}{test_path}"

    headers: Dict[str, str] = {}
    params: Dict[str, str] = {}
    if provider_id == "google":
        params["key"] = clean_key
    elif provider_id == "anthropic":
        headers["x-api-key"] = clean_key
        headers["anthropic-version"] = "2023-06-01"
    else:
        headers["Authorization"] = f"Bearer {clean_key}"

    try:
        resp = await _http_request_with_ipv4_fallback(
            "GET",
            test_url,
            timeout_sec=15.0,
            headers=headers,
            params=params or None,
        )
    except Exception as net_err:
        # Store key cleanly if offline/sandboxed while warning about live reachability
        return False, f"Network check failed ({net_err}). Key is still saved locally for when reachable."

    if resp.status_code == 200:
        return True, f"Connected to {meta['name']} successfully (HTTP 200 OK)."

    if resp.status_code in (401, 403):
        detail = ""
        try:
            body = resp.json()
            err = body.get("error") if isinstance(body, dict) else None
            if isinstance(err, dict):
                detail = err.get("message", "")
            elif isinstance(body, dict):
                detail = body.get("message") or body.get("detail") or ""
        except Exception:
            detail = resp.text[:160]
        return False, f"{meta['name']} rejected key (HTTP {resp.status_code}): {detail or 'Unauthorized'}"

    return False, f"{meta['name']} returned HTTP {resp.status_code}."


async def list_byok_keys(user_id: str) -> List[Dict[str, Any]]:
    records = await _load_user_records(user_id)
    return [_to_public_record(r) for r in records]


async def save_byok_key(
    user_id: str,
    provider: str,
    api_key: str,
    display_name: str = "",
    base_url: str = "",
    default_model: str = "",
    test_connection: bool = True,
) -> Tuple[Dict[str, Any], str]:
    provider_id = (provider or "openai").strip().lower()
    if provider_id not in BYOK_PROVIDERS:
        raise ValueError(f"Unknown BYOK provider: {provider_id}")

    clean_key = (api_key or "").strip()
    if not clean_key:
        raise ValueError("API key cannot be empty.")

    meta = BYOK_PROVIDERS[provider_id]
    raw_base = (base_url or meta["baseUrl"] or "").strip().rstrip("/")
    if not raw_base:
        raise ValueError("Base URL is required for custom OpenAI-compatible providers.")
    resolved_base = validate_external_url(raw_base)
    resolved_model = (default_model or meta["defaultModel"] or "").strip()

    is_valid = True
    probe_msg = f"{meta['name']} key encrypted and saved."
    if test_connection:
        is_valid, probe_msg = await probe_byok_provider(provider_id, clean_key, resolved_base)

    key_id = f"byok_{provider_id}_{uuid.uuid4().hex[:8]}"
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    tested_str = time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime())

    record = {
        "id": key_id,
        "provider": provider_id,
        "providerName": meta["name"],
        "keyMasked": mask_api_key(clean_key),
        "encryptedKey": encrypt_key(clean_key),
        "displayName": (display_name or "").strip() or f"{meta['name']} Key",
        "baseUrl": resolved_base,
        "defaultModel": resolved_model,
        "isActive": True,
        "isValid": bool(is_valid),
        "lastTestedAt": tested_str,
        "associatedModelCount": meta["associatedModelCount"],
        "createdAt": now_str,
    }

    records = await _load_user_records(user_id)
    records.insert(0, record)
    await _save_user_records(user_id, records)
    return _to_public_record(record), probe_msg


async def test_byok_key_by_id(user_id: str, key_id: str) -> Tuple[Dict[str, Any], str]:
    records = await _load_user_records(user_id)
    target_idx = next((i for i, r in enumerate(records) if r.get("id") == key_id), None)
    if target_idx is None:
        raise LookupError("BYOK key not found.")

    rec = records[target_idx]
    raw_key = decrypt_key(rec["encryptedKey"])
    is_valid, msg = await probe_byok_provider(
        rec.get("provider", "openai"),
        raw_key,
        rec.get("baseUrl", ""),
    )
    rec["isValid"] = bool(is_valid)
    rec["lastTestedAt"] = time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime())
    records[target_idx] = rec
    await _save_user_records(user_id, records)
    return _to_public_record(rec), msg


async def toggle_byok_key(user_id: str, key_id: str) -> Dict[str, Any]:
    records = await _load_user_records(user_id)
    target_idx = next((i for i, r in enumerate(records) if r.get("id") == key_id), None)
    if target_idx is None:
        raise LookupError("BYOK key not found.")
    records[target_idx]["isActive"] = not bool(records[target_idx].get("isActive", True))
    await _save_user_records(user_id, records)
    return _to_public_record(records[target_idx])


async def delete_byok_key(user_id: str, key_id: str) -> bool:
    records = await _load_user_records(user_id)
    filtered = [r for r in records if r.get("id") != key_id]
    if len(filtered) == len(records):
        return False
    await _save_user_records(user_id, filtered)
    return True


async def get_active_byok_secret(
    user_ids: List[str],
    provider: str,
) -> Optional[Dict[str, Any]]:
    provider_id = (provider or "").strip().lower()
    seen = set()
    candidates: List[Dict[str, Any]] = []
    for uid in user_ids:
        if not uid or uid in seen:
            continue
        seen.add(uid)
        recs = await _load_user_records(uid)
        for rec in recs:
            if rec.get("provider") == provider_id and rec.get("isActive", True) and rec.get("encryptedKey"):
                candidates.append(rec)

    if not candidates:
        return None

    # Prefer verified keys first
    chosen = next((c for c in candidates if c.get("isValid")), candidates[0])
    try:
        raw_key = decrypt_key(chosen["encryptedKey"])
    except Exception:
        return None

    meta = BYOK_PROVIDERS.get(provider_id, BYOK_PROVIDERS["custom"])
    return {
        "keyId": chosen.get("id"),
        "provider": provider_id,
        "providerName": meta["name"],
        "apiKey": raw_key,
        "baseUrl": (chosen.get("baseUrl") or meta["baseUrl"]).rstrip("/"),
        "defaultModel": chosen.get("defaultModel") or meta["defaultModel"],
        "protocol": meta["protocol"],
    }


def resolve_provider_for_model(model_id: str) -> Tuple[str, str]:
    """
    Maps a workspace UI modelId to (provider_id, remote_model_name).
    Returns ('ollama', model_id) if not mapped to a cloud BYOK provider.
    """
    raw = (model_id or "").strip()
    low = raw.lower()

    prefix_routes = (
        ("hf/", "huggingface", True),
        ("hf:", "huggingface", True),
        ("groq/", "groq", True),
        ("groq:", "groq", True),
        ("together/", "together", True),
        ("together:", "together", True),
        ("xai/", "xai", True),
        ("xai:", "xai", True),
        ("deepseek/", "deepseek", True),
        ("deepseek:", "deepseek", True),
        ("mistral/", "mistral", True),
        ("mistral:", "mistral", True),
        ("cohere/", "cohere", True),
        ("cohere:", "cohere", True),
        ("perplexity/", "perplexity", True),
        ("perplexity:", "perplexity", True),
        ("custom/", "custom", True),
        ("custom:", "custom", True),
    )
    for prefix, provider, strip in prefix_routes:
        if low.startswith(prefix):
            remote = raw[len(prefix):] if strip else raw
            return provider, remote

    if low.startswith("openrouter/"):
        # Keep "openrouter/auto" intact; strip outer namespace for e.g. openrouter/anthropic/claude-3.5-sonnet
        remote = raw if low in ("openrouter/auto", "openrouter/auto-code", "openrouter/auto-beta") else raw[len("openrouter/"):]
        return "openrouter", remote

    if low.startswith("gemini"):
        return "google", raw

    if low.startswith(("gpt-", "o1", "o3", "o4", "chatgpt-")):
        return "openai", raw

    if low.startswith("claude-"):
        anthropic_aliases = {
            "claude-3-5-sonnet": "claude-3-5-sonnet-latest",
            "claude-3-7-sonnet": "claude-3-7-sonnet-latest",
            "claude-3-5-haiku": "claude-3-5-haiku-latest",
        }
        return "anthropic", anthropic_aliases.get(low, raw)

    if low.startswith("grok-"):
        return "xai", raw

    if low in ("deepseek-chat", "deepseek-reasoner"):
        return "deepseek", raw

    if low.startswith(("mistral-large", "mistral-small", "codestral", "pixtral", "open-mistral")):
        return "mistral", raw
    if low == "mistral-nemo-12b":
        return "mistral", "open-mistral-nemo"

    if low.startswith(("command-a", "command-r")):
        return "cohere", raw

    if low.startswith("sonar"):
        return "perplexity", raw

    # Hugging Face Hub style repo id e.g. "Qwen/Qwen2.5-72B-Instruct"
    if "/" in raw:
        return "huggingface", raw

    return "ollama", raw


async def _stream_sse_lines(
    method: str,
    url: str,
    headers: Dict[str, str],
    payload: Dict[str, Any],
) -> AsyncGenerator[str, None]:
    """
    Streams lines from an HTTP POST request with automatic Windows IPv4 fallback on ConnectError.
    """
    async def _run_with_client(client: httpx.AsyncClient) -> AsyncGenerator[str, None]:
        async with client.stream(method, url, headers=headers, json=payload) as resp:
            if resp.status_code >= 400:
                body = (await resp.aread()).decode("utf-8", errors="replace")
                raise RuntimeError(f"Provider HTTP {resp.status_code}: {body[:350]}")
            async for line in resp.aiter_lines():
                if line:
                    yield line

    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            async for line in _run_with_client(client):
                yield line
    except httpx.ConnectError as first_err:
        try:
            transport = httpx.AsyncHTTPTransport(local_address="0.0.0.0", retries=1)
            async with httpx.AsyncClient(timeout=120.0, transport=transport) as v4_client:
                async for line in _run_with_client(v4_client):
                    yield line
        except httpx.ConnectError as v4_err:
            raise RuntimeError(f"All connection attempts failed ({v4_err or first_err}).") from v4_err


async def stream_byok_chat(
    secret: Dict[str, Any],
    remote_model: str,
    system_instruction: str,
    user_prompt: str,
) -> AsyncGenerator[str, None]:
    """
    Unified streaming chat adapter for OpenAI-compatible providers (OpenAI, DeepSeek,
    xAI Grok, Groq, Hugging Face Router, OpenRouter, Mistral, Together, Perplexity, Custom),
    Anthropic Messages API, and Cohere v2 Chat API.
    """
    provider = secret["provider"]
    protocol = secret["protocol"]
    base_url = secret["baseUrl"].rstrip("/")
    api_key = secret["apiKey"]
    chosen_model = remote_model or secret.get("defaultModel") or "gpt-4o"

    if protocol == "anthropic":
        headers = {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        }
        payload: Dict[str, Any] = {
            "model": chosen_model,
            "max_tokens": 4096,
            "stream": True,
            "messages": [{"role": "user", "content": user_prompt}],
        }
        if system_instruction.strip():
            payload["system"] = system_instruction.strip()

        async for line in _stream_sse_lines("POST", f"{base_url}/messages", headers, payload):
            if not line.startswith("data: "):
                continue
            raw_data = line[6:].strip()
            if not raw_data or raw_data == "[DONE]":
                continue
            try:
                evt = json.loads(raw_data)
            except Exception:
                continue
            if evt.get("type") == "content_block_delta":
                delta = evt.get("delta") or {}
                text = delta.get("text")
                if text:
                    yield text
        return

    if protocol == "cohere":
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        messages = []
        if system_instruction.strip():
            messages.append({"role": "system", "content": system_instruction.strip()})
        messages.append({"role": "user", "content": user_prompt})
        payload = {
            "model": chosen_model,
            "messages": messages,
            "stream": True,
        }
        async for line in _stream_sse_lines("POST", f"{base_url}/v2/chat", headers, payload):
            raw_data = line[6:].strip() if line.startswith("data: ") else line.strip()
            if not raw_data or raw_data == "[DONE]":
                continue
            try:
                evt = json.loads(raw_data)
            except Exception:
                continue
            if evt.get("type") == "content-delta":
                delta = evt.get("delta") or {}
                msg = delta.get("message") or {}
                content = msg.get("content") or {}
                text = content.get("text") if isinstance(content, dict) else None
                if text:
                    yield text
        return

    # Standard OpenAI-compatible Chat Completions SSE
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    if provider == "openrouter":
        headers["HTTP-Referer"] = "http://localhost:5174"
        headers["X-Title"] = "AuraAI Workspace"

    messages = []
    if system_instruction.strip():
        messages.append({"role": "system", "content": system_instruction.strip()})
    messages.append({"role": "user", "content": user_prompt})

    payload = {
        "model": chosen_model,
        "messages": messages,
        "stream": True,
    }
    endpoint = f"{base_url}/chat/completions"
    async for line in _stream_sse_lines("POST", endpoint, headers, payload):
        if not line.startswith("data: "):
            continue
        raw_data = line[6:].strip()
        if not raw_data or raw_data == "[DONE]":
            continue
        try:
            evt = json.loads(raw_data)
        except Exception:
            continue
        choices = evt.get("choices") or []
        if not choices:
            continue
        delta = choices[0].get("delta") or {}
        content = delta.get("content")
        reasoning = delta.get("reasoning_content")
        if reasoning:
            yield reasoning
        if content:
            yield content
