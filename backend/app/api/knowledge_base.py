import pathlib
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from app.core.guardrails import guardrail_engine
from app.core.redis_client import redis_client
from app.core.url_guard import validate_external_url
from app.services.knowledge_graph import (
    delete_document_kb,
    delete_kb_node,
    get_kb_graph_view,
    index_document_knowledge_graph,
    is_kb_plugin_enabled,
    list_kb_scopes,
    query_kb_entries,
    save_qa_to_knowledge_base,
)

router = APIRouter()


class SaveKBRequest(BaseModel):
    scope: str = "chat"  # "chat" | "doc"
    docName: str = Field(default="", max_length=255)
    question: str = Field(..., min_length=1, max_length=4000)
    answer: str = Field(..., min_length=1, max_length=24000)
    modelUsed: str = Field(default="", max_length=120)
    queryIntent: str = Field(default="factual", max_length=32)
    sensitivityMode: str = Field(default="", max_length=32)
    hitlChoice: str = Field(default="", max_length=64)
    validation: Optional[Dict[str, Any]] = None


class IndexDocKBRequest(BaseModel):
    docName: str = Field(..., min_length=1, max_length=255)
    storageMode: str = Field(default="both", max_length=32)  # "vector" | "knowledge_base" | "both"
    chunks: List[Dict[str, Any]] = Field(default_factory=list, max_length=500)
    summary: str = Field(default="", max_length=2000)
    pages: int = Field(default=1, ge=1, le=5000)
    size: str = Field(default="", max_length=64)
    sourceUrl: str = Field(default="", max_length=1024)


class QueryKBRequest(BaseModel):
    scope: str = "chat"
    docName: str = Field(default="", max_length=255)
    query: str = Field(default="", max_length=2000)


async def _kb_user_id(authorization: Optional[str]) -> str:
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:].strip()
        if token:
            try:
                uid = await redis_client.get(f"session:{token}")
                if uid:
                    return str(uid)
            except Exception:
                pass
            raise HTTPException(status_code=401, detail="Invalid or expired session token.")
    return "guest_user_default"


def _validate_scope(scope: str) -> str:
    clean = (scope or "chat").strip().lower()
    if clean not in ("chat", "doc"):
        raise HTTPException(status_code=400, detail="scope must be 'chat' or 'doc'.")
    return clean


@router.get("/status")
async def get_knowledge_base_status(authorization: Optional[str] = Header(None)):
    uid = await _kb_user_id(authorization)
    enabled = await is_kb_plugin_enabled(uid)
    scopes = list_kb_scopes(uid)
    return {
        "enabled": enabled,
        "pluginId": "plug_knowledge_graph",
        "scopesCount": len(scopes),
        "scopes": scopes,
    }


@router.get("/list")
async def list_knowledge_bases(authorization: Optional[str] = Header(None)):
    uid = await _kb_user_id(authorization)
    enabled = await is_kb_plugin_enabled(uid)
    return {
        "success": True,
        "enabled": enabled,
        "scopes": list_kb_scopes(uid),
    }


@router.get("/graph")
async def get_knowledge_graph(
    scope: str = "chat",
    documentName: str = "",
    authorization: Optional[str] = Header(None),
):
    uid = await _kb_user_id(authorization)
    clean_scope = _validate_scope(scope)
    clean_doc = pathlib.Path(documentName).name if documentName.strip() else ""
    data = get_kb_graph_view(uid, scope=clean_scope, doc_name=clean_doc)
    return {"success": True, **data}


@router.post("/save")
async def save_to_knowledge_base(
    req: SaveKBRequest,
    authorization: Optional[str] = Header(None),
):
    uid = await _kb_user_id(authorization)
    if not await is_kb_plugin_enabled(uid):
        raise HTTPException(status_code=403, detail="Neural Knowledge Base plugin is disabled for this user.")

    clean_scope = _validate_scope(req.scope)
    guard_q = guardrail_engine.inspect_input(req.question, profile="chat")
    if not guard_q.allowed:
        raise HTTPException(status_code=400, detail=guard_q.blocked_reason or "Question blocked by safety guardrail.")
    clean_doc = pathlib.Path(req.docName).name if req.docName.strip() else ""
    if clean_scope == "doc" and not clean_doc:
        raise HTTPException(status_code=400, detail="docName is required when scope is 'doc'.")

    try:
        res = await save_qa_to_knowledge_base(
            user_id=uid,
            scope=clean_scope,
            question=guard_q.sanitized_text,
            answer=req.answer,
            doc_name=clean_doc,
            model_used=req.modelUsed,
            validation=req.validation,
            query_intent=req.queryIntent,
            sensitivity_mode=req.sensitivityMode,
            hitl_choice=req.hitlChoice,
        )
        return res
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.post("/index-document")
async def index_document_kb_endpoint(
    req: IndexDocKBRequest,
    authorization: Optional[str] = Header(None),
):
    uid = await _kb_user_id(authorization)
    if not await is_kb_plugin_enabled(uid):
        raise HTTPException(status_code=403, detail="Neural Knowledge Base plugin is disabled for this user.")

    clean_doc = pathlib.Path(req.docName).name.strip()
    if not clean_doc:
        raise HTTPException(status_code=400, detail="docName is required")

    safe_url = ""
    if req.sourceUrl.strip():
        try:
            safe_url = validate_external_url(req.sourceUrl.strip())
        except ValueError as ue:
            raise HTTPException(status_code=400, detail=f"Invalid sourceUrl: {ue}")

    rec = index_document_knowledge_graph(
        user_id=uid,
        doc_name=clean_doc,
        chunks=req.chunks,
        storage_mode=req.storageMode,
        summary=req.summary,
        pages=req.pages,
        size=req.size,
        source_url=safe_url,
    )
    return {
        "success": True,
        "docName": clean_doc,
        "storageMode": rec.get("storageMode"),
        "nodesCount": len(rec.get("nodes") or []),
        "edgesCount": len(rec.get("edges") or []),
    }


@router.post("/query")
async def search_knowledge_base(
    req: QueryKBRequest,
    authorization: Optional[str] = Header(None),
):
    uid = await _kb_user_id(authorization)
    if not await is_kb_plugin_enabled(uid):
        raise HTTPException(status_code=403, detail="Neural Knowledge Base plugin is disabled for this user.")

    clean_scope = _validate_scope(req.scope)
    clean_doc = pathlib.Path(req.docName).name if req.docName.strip() else ""
    matches = query_kb_entries(uid, scope=clean_scope, query=req.query, doc_name=clean_doc)
    return {
        "success": True,
        "scope": clean_scope,
        "docName": clean_doc,
        "results": matches,
    }


@router.delete("/node/{node_id}")
async def remove_kb_node(
    node_id: str,
    scope: str = "chat",
    documentName: str = "",
    authorization: Optional[str] = Header(None),
):
    uid = await _kb_user_id(authorization)
    clean_scope = _validate_scope(scope)
    clean_doc = pathlib.Path(documentName).name if documentName.strip() else ""
    deleted = delete_kb_node(uid, node_id=node_id, scope=clean_scope, doc_name=clean_doc)
    return {"success": True, "deleted": deleted, "nodeId": node_id}


@router.delete("/scope")
async def remove_kb_scope(
    scope: str = "doc",
    documentName: str = "",
    authorization: Optional[str] = Header(None),
):
    uid = await _kb_user_id(authorization)
    clean_scope = _validate_scope(scope)
    clean_doc = pathlib.Path(documentName).name if documentName.strip() else ""
    if clean_scope == "doc" and clean_doc:
        deleted = delete_document_kb(uid, clean_doc)
        return {"success": True, "deleted": deleted, "docName": clean_doc}
    raise HTTPException(status_code=400, detail="Specify documentName to delete a Document Knowledge Base.")
