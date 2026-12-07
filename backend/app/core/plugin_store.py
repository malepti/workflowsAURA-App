import json
import pathlib
from typing import Any, Dict, List, Optional

from app.core.redis_client import redis_client
from app.core.security import decrypt_key, encrypt_key, mask_api_key

VAULT_FILE = pathlib.Path(__file__).resolve().parent.parent.parent / "data" / ".plugins_vault.json"


def _read_disk_vault() -> Dict[str, Any]:
    try:
        if VAULT_FILE.exists():
            return json.loads(VAULT_FILE.read_text(encoding="utf-8"))
    except Exception:
        pass
    return {}


def _write_disk_vault(data: Dict[str, Any]) -> None:
    try:
        VAULT_FILE.parent.mkdir(parents=True, exist_ok=True)
        VAULT_FILE.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass


PLUGIN_CATALOG: List[Dict[str, Any]] = [
    {
        "id": "plug_search",
        "name": "Web Search & Grounding",
        "category": "Search",
        "description": "Enables live internet browsing, DuckDuckGo search, and automated citation retrieval for real-time news.",
        "isEnabled": True,
        "isBuiltIn": True,
        "iconName": "Globe",
        "permissions": ["Network outbound", "Extract URLs"],
        "status": "connected",
        "author": "AuraAI Official",
        "usageCount": 1420,
        "whereUsed": "Chat (/web) & Real-Time Grounding",
    },
    {
        "id": "plug_doc",
        "name": "File & Document Analysis",
        "category": "Developer",
        "description": "Parses PDFs, spreadsheets, Word docs, and codebases with semantic chunking and summarization.",
        "isEnabled": True,
        "isBuiltIn": True,
        "iconName": "FileText",
        "permissions": ["Read uploaded files", "Extract text"],
        "status": "connected",
        "author": "AuraAI Official",
        "usageCount": 890,
        "whereUsed": "Document Analysis (RAG)",
    },
    {
        "id": "plug_code",
        "name": "Code Sandbox & Execution",
        "category": "Developer",
        "description": "Sandboxed runner for Python, TypeScript, SQL, Java, C, and C# with stdout capture.",
        "isEnabled": True,
        "isBuiltIn": True,
        "iconName": "Terminal",
        "permissions": ["Isolated runner", "Capture standard output"],
        "status": "connected",
        "author": "AuraAI Official",
        "usageCount": 1105,
        "whereUsed": "Code Execution Studio",
    },
    {
        "id": "plug_image",
        "name": "Image Generation Studio",
        "category": "Creative",
        "description": "Connect your own OpenRouter, OpenAI, Gemini Imagen, Together, Stability, or Hugging Face key, auto-load models for that key, and generate images in Chat via /image.",
        "isEnabled": False,
        "isBuiltIn": False,
        "iconName": "Sparkles",
        "permissions": ["Live model discovery", "Text-to-image generation", "Encrypted API Key"],
        "status": "needs_auth",
        "author": "OpenRouter / OpenAI / Gemini / Stability / HF",
        "usageCount": 640,
        "whereUsed": "Chat (/image) & Image Studio",
        "providers": ["openrouter", "openai", "gemini", "together", "stability", "huggingface", "custom"],
    },
    {
        "id": "plug_vectordb",
        "name": "Vector DB RAG (Qdrant / Pinecone / pgvector)",
        "category": "Data",
        "description": "Switches Document Analysis from default local FAISS to persistent Qdrant Cloud, Pinecone, or PostgreSQL pgvector semantic search.",
        "isEnabled": False,
        "isBuiltIn": False,
        "iconName": "Database",
        "permissions": ["Vector upsert", "Semantic similarity query", "Encrypted API Key"],
        "status": "needs_auth",
        "author": "Qdrant / Pinecone / PostgreSQL",
        "usageCount": 780,
        "whereUsed": "Document Analysis & Workflow RAG",
        "providers": ["qdrant", "pinecone", "pgvector"],
    },
    {
        "id": "plug_notion",
        "name": "Notion / Confluence Sync",
        "category": "Productivity",
        "description": "Sync live company wikis, SOPs, and engineering docs straight into Document Analysis & Chat with page URL citations.",
        "isEnabled": False,
        "isBuiltIn": False,
        "iconName": "BookOpen",
        "permissions": ["Read workspace pages", "Sync knowledge chunks"],
        "status": "needs_auth",
        "author": "Notion / Atlassian",
        "usageCount": 520,
        "whereUsed": "Document Analysis & Chat Q&A",
        "providers": ["notion", "confluence"],
    },
    {
        "id": "plug_github",
        "name": "GitHub / GitLab PR Sync",
        "category": "Developer",
        "description": "Stores an encrypted Personal Access Token for private repo audits, branch scans, and PR diff imports.",
        "isEnabled": False,
        "isBuiltIn": False,
        "iconName": "GitBranch",
        "permissions": ["Read PR diffs", "List private branches"],
        "status": "needs_auth",
        "author": "GitHub / GitLab",
        "usageCount": 615,
        "whereUsed": "Code Review Agent",
        "providers": ["github", "gitlab"],
    },
    {
        "id": "plug_jira",
        "name": "Jira / Linear Issue Tracker",
        "category": "Productivity",
        "description": "Create engineering tickets directly from security or logic vulnerabilities found by the Code Review Agent.",
        "isEnabled": False,
        "isBuiltIn": False,
        "iconName": "Ticket",
        "permissions": ["Create issues", "Attach code snippets"],
        "status": "needs_auth",
        "author": "Atlassian / Linear",
        "usageCount": 410,
        "whereUsed": "Code Review Agent & Workflows",
        "providers": ["jira", "linear"],
    },
    {
        "id": "plug_slack",
        "name": "Slack / Teams Alert Webhook",
        "category": "Productivity",
        "description": "Push Code Review findings, workflow escalation alerts, and rate-limit notices to Slack, Teams, or Discord channels.",
        "isEnabled": False,
        "isBuiltIn": False,
        "iconName": "MessageSquare",
        "permissions": ["Post channel alerts", "Incoming webhook"],
        "status": "needs_auth",
        "author": "Slack / Microsoft",
        "usageCount": 490,
        "whereUsed": "Code Review Agent & Workflows",
        "providers": ["slack", "discord", "teams"],
    },
    {
        "id": "plug_tavily",
        "name": "Tavily / Firecrawl Deep Search",
        "category": "Search",
        "description": "Upgrades live web grounding with full-page content extraction and structured research snippets via API Key.",
        "isEnabled": False,
        "isBuiltIn": False,
        "iconName": "Radar",
        "permissions": ["Deep web crawl", "Extract markdown context"],
        "status": "needs_auth",
        "author": "Tavily / Firecrawl",
        "usageCount": 365,
        "whereUsed": "Chat Live Web Grounding",
        "providers": ["tavily", "firecrawl"],
    },
    {
        "id": "plug_gdrive",
        "name": "Google Drive Integration",
        "category": "Productivity",
        "description": "Directly browse and import your Google Docs, Sheets, and Slides into the chat workspace.",
        "isEnabled": False,
        "isBuiltIn": False,
        "iconName": "HardDrive",
        "permissions": ["Read Drive metadata", "Import file stream"],
        "status": "needs_auth",
        "author": "Google Workspace",
        "usageCount": 310,
        "whereUsed": "Document Analysis & Chat",
        "providers": ["gdrive"],
    },
    {
        "id": "plug_calendar",
        "name": "Calendar & Event Scheduler",
        "category": "Productivity",
        "description": "Automates scheduling, checks attendee availability, and drafts event summaries from conversations.",
        "isEnabled": False,
        "isBuiltIn": False,
        "iconName": "Calendar",
        "permissions": ["Read calendar events", "Create appointment draft"],
        "status": "needs_auth",
        "author": "AuraAI Official",
        "usageCount": 195,
        "whereUsed": "Chat & Workflow Automations",
        "providers": ["google_calendar"],
    },
    {
        "id": "plug_knowledge_graph",
        "name": "Neural Knowledge Base (Graphify)",
        "category": "Data",
        "description": "Opt-in per-PDF and Chat Second Brain knowledge graphs: choose Vector, Graph KB, or Both on upload, reuse verified PDF Q&As at 0 tokens, and save Chat insights.",
        "isEnabled": False,
        "isBuiltIn": True,
        "iconName": "Network",
        "permissions": ["Per-user isolated graphs", "Save curated Q&A memory", "Graph-guided RAG"],
        "status": "connected",
        "author": "AuraAI Official",
        "usageCount": 540,
        "whereUsed": "Document Analysis & Chat Home",
    },
]


def _redis_key(user_id: str, plugin_id: str) -> str:
    uid = user_id or "guest_user_default"
    return f"plugin_cfg:{uid}:{plugin_id}"


async def get_plugin_raw_record(user_id: str, plugin_id: str) -> Optional[Dict[str, Any]]:
    rkey = _redis_key(user_id, plugin_id)
    raw = await redis_client.get(rkey)
    if raw:
        try:
            return json.loads(raw)
        except Exception:
            pass
    vault = _read_disk_vault()
    rec = vault.get(rkey)
    return rec if isinstance(rec, dict) else None


async def get_active_plugin_config(user_id: str, plugin_id: str) -> Optional[Dict[str, Any]]:
    """
    Returns decrypted runtime configuration if the plugin is enabled and connected.
    Falls back to guest/global workspace config when user_id isn't guest_user_default
    and no user-specific record exists yet.
    """
    rec = await get_plugin_raw_record(user_id, plugin_id)
    if not rec and user_id != "guest_user_default" and plugin_id not in ("plug_vectordb", "plug_image", "plug_knowledge_graph"):
        rec = await get_plugin_raw_record("guest_user_default", plugin_id)
    if not rec or not rec.get("isEnabled", False):
        return None

    decrypted_key = None
    enc_key = rec.get("encryptedApiKey")
    if enc_key:
        try:
            decrypted_key = decrypt_key(enc_key)
        except Exception:
            decrypted_key = None

    return {
        "pluginId": plugin_id,
        "provider": rec.get("provider", ""),
        "endpointUrl": rec.get("endpointUrl", ""),
        "collectionOrProject": rec.get("collectionOrProject", ""),
        "extra": rec.get("extra", ""),
        "apiKey": decrypted_key or "",
    }


async def save_plugin_config(
    user_id: str,
    plugin_id: str,
    provider: str = "",
    endpoint_url: str = "",
    api_key: str = "",
    collection_or_project: str = "",
    extra: str = "",
    is_enabled: bool = True,
) -> Dict[str, Any]:
    existing = await get_plugin_raw_record(user_id, plugin_id) or {}
    clean_key = api_key.strip()
    if clean_key:
        encrypted_api_key = encrypt_key(clean_key)
        key_masked = mask_api_key(clean_key)
    else:
        encrypted_api_key = existing.get("encryptedApiKey", "")
        key_masked = existing.get("keyMasked", "")

    has_credential = bool(
        encrypted_api_key
        or endpoint_url.strip()
        or existing.get("endpointUrl")
        or provider.strip().lower() == "pgvector"
    )
    record = {
        "pluginId": plugin_id,
        "isEnabled": is_enabled,
        "status": "connected" if has_credential else "needs_auth",
        "provider": provider.strip() or existing.get("provider", ""),
        "endpointUrl": endpoint_url.strip() or existing.get("endpointUrl", ""),
        "collectionOrProject": collection_or_project.strip() or existing.get("collectionOrProject", ""),
        "extra": extra.strip() or existing.get("extra", ""),
        "encryptedApiKey": encrypted_api_key,
        "keyMasked": key_masked,
    }
    rkey = _redis_key(user_id, plugin_id)
    await redis_client.set(rkey, json.dumps(record), ex=60 * 60 * 24 * 365)
    vault = _read_disk_vault()
    vault[rkey] = record
    _write_disk_vault(vault)
    return record


async def set_plugin_enabled(user_id: str, plugin_id: str, is_enabled: bool) -> Dict[str, Any]:
    base = next((p for p in PLUGIN_CATALOG if p["id"] == plugin_id), None)
    existing = await get_plugin_raw_record(user_id, plugin_id) or {}
    default_status = base["status"] if base else "needs_auth"
    record = {
        **existing,
        "pluginId": plugin_id,
        "isEnabled": is_enabled,
        "status": existing.get("status", default_status),
    }
    rkey = _redis_key(user_id, plugin_id)
    await redis_client.set(rkey, json.dumps(record), ex=60 * 60 * 24 * 365)
    vault = _read_disk_vault()
    vault[rkey] = record
    _write_disk_vault(vault)
    return record


async def disconnect_plugin(user_id: str, plugin_id: str) -> None:
    rkey = _redis_key(user_id, plugin_id)
    await redis_client.delete(rkey)
    vault = _read_disk_vault()
    if rkey in vault:
        vault.pop(rkey, None)
        _write_disk_vault(vault)


async def list_plugins_for_user(user_id: str) -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    for base in PLUGIN_CATALOG:
        rec = await get_plugin_raw_record(user_id, base["id"])
        if not rec and user_id != "guest_user_default" and base["id"] not in ("plug_vectordb", "plug_image", "plug_knowledge_graph"):
            rec = await get_plugin_raw_record("guest_user_default", base["id"])

        item = {**base}
        if rec:
            item["isEnabled"] = bool(rec.get("isEnabled", base["isEnabled"]))
            item["status"] = rec.get("status", base["status"])
            item["configSummary"] = {
                "provider": rec.get("provider", ""),
                "endpointUrl": rec.get("endpointUrl", ""),
                "collectionOrProject": rec.get("collectionOrProject", ""),
                "extra": rec.get("extra", ""),
                "keyMasked": rec.get("keyMasked", ""),
            }
        else:
            item["configSummary"] = None
        items.append(item)
    return items
