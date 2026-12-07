from typing import Any, Dict, Optional

import httpx
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from app.core.plugin_store import (
    disconnect_plugin,
    get_active_plugin_config,
    get_plugin_raw_record,
    list_plugins_for_user,
    save_plugin_config,
    set_plugin_enabled,
)
from app.core.redis_client import redis_client
from app.core.security import decrypt_key
from app.core.url_guard import validate_external_url
from app.services.image_gen import fetch_image_models_for_key
from app.services.vector_rag import test_vectordb_connection

router = APIRouter()


class ConfigurePluginRequest(BaseModel):
    provider: str = ""
    endpointUrl: str = ""
    apiKey: str = ""
    collectionOrProject: str = ""
    extra: str = ""
    testConnection: bool = True


class TogglePluginRequest(BaseModel):
    isEnabled: bool


class CreateIssueRequest(BaseModel):
    title: str
    description: str
    severity: str = "high"
    filename: str = ""


class NotifySlackRequest(BaseModel):
    title: str
    summary: str
    channel: Optional[str] = None


async def _resolve_user_id(authorization: Optional[str]) -> str:
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:].strip()
        if token:
            try:
                uid = await redis_client.get(f"session:{token}")
                if uid:
                    return str(uid)
            except HTTPException:
                raise
            except Exception:
                pass
            raise HTTPException(status_code=401, detail="Invalid or expired session token.")
    return "guest_user_default"


async def _resolve_probe_key(user_id: str, plugin_id: str, supplied_key: str) -> str:
    clean = (supplied_key or "").strip()
    if clean:
        return clean
    existing = await get_plugin_raw_record(user_id, plugin_id)
    if existing and existing.get("encryptedApiKey"):
        try:
            return decrypt_key(existing["encryptedApiKey"])
        except Exception:
            return ""
    return ""


async def _run_plugin_probe(plugin_id: str, req: ConfigurePluginRequest, user_id: str = "guest_user_default") -> Dict[str, Any]:
    if not req.testConnection:
        return {"tested": False, "ok": True, "message": "Credentials saved (encrypted)."}

    probe_key = await _resolve_probe_key(user_id, plugin_id, req.apiKey)

    if plugin_id == "plug_vectordb":
        ok, msg = await test_vectordb_connection(req.provider or "qdrant", req.endpointUrl, probe_key)
        return {"tested": True, "ok": ok, "message": msg}

    if plugin_id == "plug_image":
        ok, msg, models = await fetch_image_models_for_key(
            provider=req.provider or "openrouter",
            api_key=probe_key,
            endpoint_url=req.endpointUrl,
        )
        return {"tested": True, "ok": ok, "message": msg, "models": models}

    if plugin_id == "plug_notion":
        prov = (req.provider or "notion").lower()
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                if prov == "notion":
                    res = await client.get(
                        "https://api.notion.com/v1/users/me",
                        headers={"Authorization": f"Bearer {req.apiKey}", "Notion-Version": "2022-06-28"},
                    )
                    return {
                        "tested": True,
                        "ok": res.status_code == 200,
                        "message": "Notion workspace verified." if res.status_code == 200 else f"Notion HTTP {res.status_code}",
                    }
                if prov == "confluence":
                    base = req.endpointUrl.strip().rstrip("/")
                    api_root = base if base.endswith("/wiki") else f"{base}/wiki"
                    auth = (req.extra.strip(), req.apiKey) if req.extra.strip() else None
                    headers = {"Accept": "application/json"} if auth else {"Authorization": f"Bearer {req.apiKey}"}
                    res = await client.get(f"{api_root}/rest/api/space?limit=1", headers=headers, auth=auth)
                    return {
                        "tested": True,
                        "ok": res.status_code == 200,
                        "message": "Confluence workspace verified." if res.status_code == 200 else f"Confluence HTTP {res.status_code}",
                    }
        except Exception as exc:
            return {"tested": True, "ok": False, "message": f"Probe warning: {exc}"}

    if plugin_id == "plug_github":
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                res = await client.get(
                    "https://api.github.com/user",
                    headers={"Authorization": f"Bearer {req.apiKey}", "User-Agent": "AuraAI-PluginHub"},
                )
                if res.status_code == 200:
                    login = res.json().get("login", "verified")
                    return {"tested": True, "ok": True, "message": f"GitHub token verified (@{login})."}
                return {"tested": True, "ok": False, "message": f"GitHub returned HTTP {res.status_code}"}
        except Exception as exc:
            return {"tested": True, "ok": False, "message": f"Probe warning: {exc}"}

    if plugin_id == "plug_tavily" and req.provider.lower() == "tavily" and req.apiKey:
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                res = await client.post(
                    "https://api.tavily.com/search",
                    json={"api_key": req.apiKey, "query": "test", "max_results": 1},
                )
                return {
                    "tested": True,
                    "ok": res.status_code == 200,
                    "message": "Tavily API key verified." if res.status_code == 200 else f"Tavily HTTP {res.status_code}",
                }
        except Exception as exc:
            return {"tested": True, "ok": False, "message": f"Probe warning: {exc}"}

    return {"tested": False, "ok": True, "message": "Configuration saved and encrypted."}


class DiscoverModelsRequest(BaseModel):
    provider: str = "openrouter"
    endpointUrl: str = ""
    apiKey: str = ""


def _validate_plugin_endpoint(plugin_id: str, provider: str, endpoint_url: str) -> str:
    clean = (endpoint_url or "").strip()
    if not clean:
        return ""
    prov = (provider or "").strip().lower()
    if plugin_id == "plug_vectordb" and prov == "pgvector" and clean.startswith(("postgresql://", "postgres://")):
        # Allow PostgreSQL DSNs for pgvector while still blocking cloud metadata hosts
        if "169.254.169.254" in clean or "metadata.google.internal" in clean:
            raise HTTPException(status_code=400, detail="Blocked metadata host in PostgreSQL DSN.")
        return clean
    try:
        return validate_external_url(clean)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@router.post("/plug_image/models")
async def discover_image_models(
    payload: DiscoverModelsRequest,
    authorization: Optional[str] = Header(None),
):
    """
    Validates an Image Generation API Key (newly provided or previously saved encrypted)
    and returns the live list of compatible text-to-image models for selection in UI.
    """
    uid = await _resolve_user_id(authorization)
    _validate_plugin_endpoint("plug_image", payload.provider, payload.endpointUrl)
    raw_key = await _resolve_probe_key(uid, "plug_image", payload.apiKey)

    ok, msg, models = await fetch_image_models_for_key(
        provider=payload.provider or "openrouter",
        api_key=raw_key,
        endpoint_url=payload.endpointUrl,
    )
    return {"success": ok, "message": msg, "models": models}


@router.get("")
async def get_plugins(authorization: Optional[str] = Header(None)):
    uid = await _resolve_user_id(authorization)
    items = await list_plugins_for_user(uid)
    return {"plugins": items}


@router.post("/{plugin_id}/configure")
async def configure_plugin(
    plugin_id: str,
    payload: ConfigurePluginRequest,
    authorization: Optional[str] = Header(None),
):
    uid = await _resolve_user_id(authorization)
    _validate_plugin_endpoint(plugin_id, payload.provider, payload.endpointUrl)
    probe = await _run_plugin_probe(plugin_id, payload, user_id=uid)
    chosen_collection = payload.collectionOrProject
    if plugin_id == "plug_image" and not chosen_collection.strip() and probe.get("models"):
        chosen_collection = str(probe["models"][0].get("id") or "")
    record = await save_plugin_config(
        user_id=uid,
        plugin_id=plugin_id,
        provider=payload.provider,
        endpoint_url=payload.endpointUrl,
        api_key=payload.apiKey,
        collection_or_project=chosen_collection,
        extra=payload.extra,
        is_enabled=True,
    )
    return {
        "success": True,
        "pluginId": plugin_id,
        "status": record["status"],
        "isEnabled": record["isEnabled"],
        "configSummary": {
            "provider": record["provider"],
            "endpointUrl": record["endpointUrl"],
            "collectionOrProject": record["collectionOrProject"],
            "extra": record["extra"],
            "keyMasked": record["keyMasked"],
        },
        "probe": probe,
    }


@router.post("/{plugin_id}/toggle")
async def toggle_plugin(
    plugin_id: str,
    payload: TogglePluginRequest,
    authorization: Optional[str] = Header(None),
):
    uid = await _resolve_user_id(authorization)
    rec = await set_plugin_enabled(uid, plugin_id, payload.isEnabled)
    return {"success": True, "pluginId": plugin_id, "isEnabled": rec["isEnabled"], "status": rec["status"]}


@router.post("/{plugin_id}/disconnect")
async def remove_plugin_config(
    plugin_id: str,
    authorization: Optional[str] = Header(None),
):
    uid = await _resolve_user_id(authorization)
    await disconnect_plugin(uid, plugin_id)
    return {"success": True, "pluginId": plugin_id, "status": "needs_auth", "isEnabled": False}


@router.post("/actions/create-issue")
async def create_tracker_issue(
    payload: CreateIssueRequest,
    authorization: Optional[str] = Header(None),
):
    """
    Creates an issue in Jira or Linear from a Code Review finding using stored encrypted credentials.
    """
    uid = await _resolve_user_id(authorization)
    cfg = await get_active_plugin_config(uid, "plug_jira")
    if not cfg or not cfg.get("apiKey"):
        raise HTTPException(
            status_code=400,
            detail="Jira / Linear plugin is not connected. Configure your API key in Plugin Marketplace first.",
        )

    provider = (cfg.get("provider") or "linear").lower()
    api_key = cfg["apiKey"]
    endpoint = (cfg.get("endpointUrl") or "").strip().rstrip("/")
    project = (cfg.get("collectionOrProject") or "").strip()

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            if provider == "linear":
                query_mutation = (
                    "mutation IssueCreate($input: IssueCreateInput!) { "
                    "issueCreate(input: $input) { success issue { id identifier url } } }"
                )
                variables = {
                    "input": {
                        "teamId": project,
                        "title": f"[{payload.severity.upper()}] {payload.title}",
                        "description": f"File: `{payload.filename}`\n\n{payload.description}",
                    }
                }
                res = await client.post(
                    endpoint or "https://api.linear.app/graphql",
                    headers={"Authorization": api_key, "Content-Type": "application/json"},
                    json={"query": query_mutation, "variables": variables},
                )
                data = res.json()
                issue_info = ((data.get("data") or {}).get("issueCreate") or {}).get("issue")
                if res.status_code == 200 and issue_info:
                    return {"success": True, "provider": "Linear", "issue": issue_info}
                raise HTTPException(status_code=400, detail=f"Linear API rejected ticket: {res.text[:200]}")

            # Jira Cloud REST v3
            email = (cfg.get("extra") or "").strip()
            if not endpoint or not email or not project:
                raise HTTPException(status_code=400, detail="Jira requires Domain URL, Email, API Key, and Project Key.")
            jira_payload = {
                "fields": {
                    "project": {"key": project},
                    "summary": f"[{payload.severity.upper()}] {payload.title}"[:240],
                    "description": {
                        "type": "doc",
                        "version": 1,
                        "content": [
                            {
                                "type": "paragraph",
                                "content": [{"type": "text", "text": f"File: {payload.filename}\n\n{payload.description}"}],
                            }
                        ],
                    },
                    "issuetype": {"name": "Bug"},
                }
            }
            res = await client.post(
                f"{endpoint}/rest/api/3/issue",
                auth=(email, api_key),
                headers={"Accept": "application/json", "Content-Type": "application/json"},
                json=jira_payload,
            )
            if res.status_code in (200, 201):
                return {"success": True, "provider": "Jira", "issue": res.json()}
            raise HTTPException(status_code=res.status_code, detail=f"Jira API error: {res.text[:200]}")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to contact {provider}: {exc}")


@router.post("/actions/notify-slack")
async def notify_slack_channel(
    payload: NotifySlackRequest,
    authorization: Optional[str] = Header(None),
):
    uid = await _resolve_user_id(authorization)
    cfg = await get_active_plugin_config(uid, "plug_slack")
    if not cfg or not (cfg.get("endpointUrl") or cfg.get("apiKey")):
        raise HTTPException(
            status_code=400,
            detail="Slack / Teams Alert Webhook plugin is not connected. Add a Webhook URL in Plugin Marketplace.",
        )

    webhook_url = (cfg.get("endpointUrl") or "").strip()
    message_text = f"*{payload.title}*\n{payload.summary}"

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            if webhook_url:
                res = await client.post(webhook_url, json={"text": message_text, "content": message_text})
                if res.status_code in (200, 204):
                    return {"success": True, "message": "Notification sent to webhook."}
                raise HTTPException(status_code=res.status_code, detail=f"Webhook returned {res.status_code}")

            res = await client.post(
                "https://slack.com/api/chat.postMessage",
                headers={"Authorization": f"Bearer {cfg['apiKey']}"},
                json={"channel": payload.channel or cfg.get("collectionOrProject") or "#general", "text": message_text},
            )
            if res.status_code == 200 and res.json().get("ok"):
                return {"success": True, "message": "Posted message to Slack channel."}
            raise HTTPException(status_code=400, detail=f"Slack API error: {res.text[:200]}")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Webhook dispatch error: {exc}")
