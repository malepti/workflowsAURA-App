from typing import Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from app.core.byok_store import (
    delete_byok_key,
    list_byok_keys,
    list_supported_providers,
    save_byok_key,
    test_byok_key_by_id,
    toggle_byok_key,
)
from app.core.redis_client import redis_client

router = APIRouter()


class CreateByokKeyRequest(BaseModel):
    provider: str
    apiKey: str
    displayName: str = ""
    baseUrl: str = ""
    defaultModel: str = ""
    testConnection: bool = True


async def _resolve_byok_user_id(authorization: Optional[str]) -> str:
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:].strip()
        if token:
            try:
                uid = await redis_client.get(f"session:{token}")
                if uid:
                    return str(uid)
            except Exception:
                pass
    return "guest_user_default"


@router.get("/providers")
async def get_byok_providers():
    return {"providers": list_supported_providers()}


@router.get("")
async def get_user_byok_keys(authorization: Optional[str] = Header(None)):
    user_id = await _resolve_byok_user_id(authorization)
    keys = await list_byok_keys(user_id)
    return {"keys": keys}


@router.post("")
async def create_user_byok_key(
    request: CreateByokKeyRequest,
    authorization: Optional[str] = Header(None),
):
    user_id = await _resolve_byok_user_id(authorization)
    try:
        record, message = await save_byok_key(
            user_id=user_id,
            provider=request.provider,
            api_key=request.apiKey,
            display_name=request.displayName,
            base_url=request.baseUrl,
            default_model=request.defaultModel,
            test_connection=request.testConnection,
        )
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))
    return {"key": record, "message": message}


@router.post("/{key_id}/test")
async def test_user_byok_key(
    key_id: str,
    authorization: Optional[str] = Header(None),
):
    user_id = await _resolve_byok_user_id(authorization)
    try:
        record, message = await test_byok_key_by_id(user_id, key_id)
    except LookupError as err:
        raise HTTPException(status_code=404, detail=str(err))
    return {"key": record, "message": message}


@router.post("/{key_id}/toggle")
async def toggle_user_byok_key(
    key_id: str,
    authorization: Optional[str] = Header(None),
):
    user_id = await _resolve_byok_user_id(authorization)
    try:
        record = await toggle_byok_key(user_id, key_id)
    except LookupError as err:
        raise HTTPException(status_code=404, detail=str(err))
    return {"key": record}


@router.delete("/{key_id}")
async def remove_user_byok_key(
    key_id: str,
    authorization: Optional[str] = Header(None),
):
    user_id = await _resolve_byok_user_id(authorization)
    deleted = await delete_byok_key(user_id, key_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="BYOK key not found.")
    return {"status": "deleted", "id": key_id}
