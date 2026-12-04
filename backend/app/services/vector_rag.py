import hashlib
import importlib
import json
import math
import pathlib
import re
import uuid
from typing import Any, Dict, List, Optional, Tuple, cast

import httpx
import numpy as np

from app.core.config import settings
from app.core.load_balancer import llm_load_balancer

faiss_mod: Any = None
try:
    faiss_mod = importlib.import_module("faiss")
except ImportError:
    faiss_mod = None

genai_mod: Any = None
try:
    genai_mod = importlib.import_module("google.genai")
except ImportError:
    genai_mod = None

asyncpg_mod: Any = None
try:
    asyncpg_mod = importlib.import_module("asyncpg")
except ImportError:
    asyncpg_mod = None


EMBEDDING_DIM = 768
FAISS_STORE_DIR = pathlib.Path(__file__).resolve().parent.parent.parent / "data" / "faiss_indexes"
FAISS_STORE_DIR.mkdir(parents=True, exist_ok=True)


def _safe_user_slug(user_id: Optional[str]) -> str:
    raw = (user_id or "guest_user_default").strip() or "guest_user_default"
    slug = re.sub(r"[^a-zA-Z0-9_.-]+", "_", raw)[:48]
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:8]
    return f"{slug}_{digest}"


def _user_faiss_dir(user_id: Optional[str] = None) -> pathlib.Path:
    d = FAISS_STORE_DIR / _safe_user_slug(user_id)
    d.mkdir(parents=True, exist_ok=True)
    return d


def is_external_vectordb_active(vdb_cfg: Optional[Dict[str, Any]]) -> bool:
    if not vdb_cfg:
        return False
    prov = (vdb_cfg.get("provider") or "").lower()
    if prov in ("qdrant", "pinecone"):
        return bool((vdb_cfg.get("endpointUrl") or "").strip())
    if prov == "pgvector":
        return bool((vdb_cfg.get("endpointUrl") or "").strip() or (settings.DATABASE_URL or "").strip())
    return False


def _safe_doc_slug(doc_name: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_.-]+", "_", (doc_name or "document").strip())[:80]
    digest = hashlib.sha256((doc_name or "").encode("utf-8")).hexdigest()[:10]
    return f"{slug}_{digest}"


def _normalize_vec(arr: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(arr, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return (arr / norms).astype("float32")


def _local_hash_embedding(text: str, dim: int = EMBEDDING_DIM) -> List[float]:
    """
    Deterministic L2-normalized token + bigram embedding fallback.
    Ensures FAISS, Qdrant, and Pinecone operations never fail offline.
    """
    vec = np.zeros(dim, dtype="float32")
    tokens = re.findall(r"[a-z0-9_]{2,}", (text or "").lower())
    if not tokens:
        vec[0] = 1.0
        return vec.tolist()

    # Unigrams + bigrams for better phrase semantics locally
    features = list(tokens) + [f"{tokens[i]}_{tokens[i+1]}" for i in range(len(tokens) - 1)]
    for feat in features:
        digest = hashlib.sha256(feat.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "big") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        weight = 1.4 if "_" in feat else 1.0
        vec[idx] += sign * weight

    norm = float(np.linalg.norm(vec)) or 1.0
    normalized = cast(List[float], (vec / norm).tolist())
    return [float(x) for x in normalized]


async def generate_embeddings_batch(
    texts: List[str],
    task_type: str = "RETRIEVAL_DOCUMENT",
    batch_size: int = 32,
) -> Tuple[List[List[float]], str]:
    """
    Batched dense embeddings generator for production RAG:
      1. Google Gemini text-embedding-004 (batched)
      2. Local Ollama embeddings (/api/embeddings)
      3. Deterministic unigram+bigram L2-normalized fallback
    """
    if not texts:
        return [], "none"

    cleaned = [(t or "").strip()[:8000] or "empty" for t in texts]

    # 1. Try Gemini batched embeddings
    if settings.GEMINI_API_KEY and genai_mod is not None:
        try:
            client = genai_mod.Client(api_key=settings.GEMINI_API_KEY)
            all_vecs: List[List[float]] = []
            for start in range(0, len(cleaned), batch_size):
                batch = cleaned[start : start + batch_size]
                resp = await client.aio.models.embed_content(
                    model="text-embedding-004",
                    contents=cast(Any, batch),
                    config=cast(Any, {"task_type": task_type}),
                )
                embeddings = getattr(resp, "embeddings", None) or []
                if len(embeddings) != len(batch):
                    raise RuntimeError("Batch embedding count mismatch")
                for emb in embeddings:
                    vals = list(getattr(emb, "values", []) or [])
                    if len(vals) != EMBEDDING_DIM:
                        raise RuntimeError("Unexpected embedding dimension")
                    arr = np.array([vals], dtype="float32")
                    all_vecs.append([float(x) for x in _normalize_vec(arr)[0].tolist()])
            return all_vecs, "gemini:text-embedding-004"
        except Exception:
            pass

    # 2. Try local Ollama embeddings if available
    try:
        async with httpx.AsyncClient(timeout=6.0) as http_client:
            tags_res = await http_client.get(f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/tags")
            if tags_res.status_code == 200:
                installed = [str(m.get("name", "")) for m in tags_res.json().get("models", [])]
                embed_model = next((m for m in installed if "embed" in m.lower()), None)
                if embed_model:
                    all_vecs = []
                    for item in cleaned:
                        er = await http_client.post(
                            f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/embeddings",
                            json={"model": embed_model, "prompt": item},
                        )
                        if er.status_code == 200 and er.json().get("embedding"):
                            vec_arr = np.array([er.json()["embedding"]], dtype="float32")
                            if vec_arr.shape[1] == EMBEDDING_DIM:
                                all_vecs.append([float(x) for x in _normalize_vec(vec_arr)[0].tolist()])
                            else:
                                raise RuntimeError("Ollama embedding dim mismatch")
                        else:
                            raise RuntimeError("Ollama embedding HTTP error")
                    return all_vecs, f"ollama:{embed_model}"
    except Exception:
        pass

    # 3. Fast offline fallback
    return [_local_hash_embedding(t, EMBEDDING_DIM) for t in cleaned], "local:hash-ngram-768"


async def generate_embedding(text: str, task_type: str = "RETRIEVAL_QUERY") -> List[float]:
    vecs, _ = await generate_embeddings_batch([text], task_type=task_type)
    return vecs[0] if vecs else _local_hash_embedding(text)


# =========================================================
# LOCAL PERSISTENT FAISS STORAGE (DEFAULT WHEN CLOUD OFF)
# =========================================================


async def upsert_chunks_to_faiss(
    doc_name: str,
    chunks: List[Dict[str, Any]],
    source_url: Optional[str] = None,
    user_id: str = "guest_user_default",
    extra_meta: Optional[Dict[str, Any]] = None,
) -> Tuple[bool, str, str]:
    """
    Embeds chunks in batches and stores a per-user disk-persisted FAISS IndexFlatIP (cosine similarity).
    Returns: (success, engine_label, embedding_model)
    """
    if not chunks:
        return False, "Local FAISS (empty)", "none"

    texts = [c.get("text", "") for c in chunks]
    vectors, embed_model = await generate_embeddings_batch(texts, task_type="RETRIEVAL_DOCUMENT")
    mat = _normalize_vec(np.array(vectors, dtype="float32"))

    user_dir = _user_faiss_dir(user_id)
    slug = _safe_doc_slug(doc_name)
    index_path = user_dir / f"{slug}.faiss"
    meta_path = user_dir / f"{slug}.chunks.json"

    enriched_chunks = []
    for idx, c in enumerate(chunks):
        enriched_chunks.append(
            {
                "id": c.get("id", f"chunk-{idx}"),
                "page": int(c.get("page", 1)),
                "text": c.get("text", ""),
                "wordCount": int(c.get("wordCount", len(c.get("text", "").split()))),
                "documentName": doc_name,
                "userId": user_id,
                "sourceUrl": source_url or "",
            }
        )

    if faiss_mod is not None:
        index: Any = faiss_mod.IndexFlatIP(int(mat.shape[1]))
        index.add(mat)
        faiss_mod.write_index(index, str(index_path))
        engine_label = f"Local FAISS (IndexFlatIP • {len(enriched_chunks)} vectors)"
    else:
        np.save(str(index_path.with_suffix(".npy")), mat)
        engine_label = f"Local NumPy Cosine ({len(enriched_chunks)} vectors)"

    max_page = max((c["page"] for c in enriched_chunks), default=1)
    total_words = sum((c["wordCount"] for c in enriched_chunks), 0)
    merged_meta = dict(extra_meta or {})
    merged_meta.setdefault("name", doc_name)
    merged_meta.setdefault("pages", max_page)
    merged_meta.setdefault("words", total_words)
    merged_meta["chunksCount"] = len(enriched_chunks)
    merged_meta["vectorStore"] = engine_label
    merged_meta["embeddingModel"] = embed_model
    merged_meta["sourceUrl"] = source_url or merged_meta.get("sourceUrl", "")

    meta_payload = {
        "userId": user_id,
        "documentName": doc_name,
        "sourceUrl": source_url or "",
        "embeddingModel": embed_model,
        "docMeta": merged_meta,
        "chunks": enriched_chunks,
    }
    meta_path.write_text(json.dumps(meta_payload, ensure_ascii=False), encoding="utf-8")
    return True, engine_label, embed_model


def load_persisted_faiss_chunks(
    doc_name: str,
    user_id: str = "guest_user_default",
) -> List[Dict[str, Any]]:
    slug = _safe_doc_slug(doc_name)
    meta_path = _user_faiss_dir(user_id) / f"{slug}.chunks.json"
    if not meta_path.exists():
        return []
    try:
        data = json.loads(meta_path.read_text(encoding="utf-8"))
        return data.get("chunks", [])
    except Exception:
        return []


def list_faiss_documents(user_id: str = "guest_user_default") -> List[Dict[str, Any]]:
    user_dir = _user_faiss_dir(user_id)
    docs: List[Dict[str, Any]] = []
    for meta_path in user_dir.glob("*.chunks.json"):
        try:
            data = json.loads(meta_path.read_text(encoding="utf-8"))
            chunks = data.get("chunks", [])
            dm = dict(data.get("docMeta") or {})
            doc_name = dm.get("name") or data.get("documentName") or meta_path.stem
            first_text = chunks[0].get("text", "") if chunks else ""
            docs.append(
                {
                    "id": dm.get("id") or f"faiss_{meta_path.stem}",
                    "name": doc_name,
                    "size": dm.get("size") or f"{max(1, round(meta_path.stat().st_size / 1024, 1))} KB",
                    "pages": int(dm.get("pages") or max((int(c.get("page", 1)) for c in chunks), default=1)),
                    "words": int(dm.get("words") or sum((int(c.get("wordCount", 0)) for c in chunks), 0)),
                    "chunksCount": int(dm.get("chunksCount") or len(chunks)),
                    "hasChartData": bool(dm.get("hasChartData", False)),
                    "status": dm.get("status") or f"Indexed ({dm.get('vectorStore', 'Local FAISS')})",
                    "vectorStore": dm.get("vectorStore") or "Local FAISS (IndexFlatIP)",
                    "embeddingModel": dm.get("embeddingModel") or data.get("embeddingModel") or "local:hash-ngram-768",
                    "sourceUrl": dm.get("sourceUrl") or data.get("sourceUrl") or "",
                    "summary": dm.get("summary") or (first_text[:240].strip() + "..." if first_text else ""),
                    "previewSnippet": dm.get("previewSnippet") or first_text[:800],
                    "timestamp": int(dm.get("timestamp") or meta_path.stat().st_mtime),
                }
            )
        except Exception:
            continue
    docs.sort(key=lambda d: int(d.get("timestamp", 0)), reverse=True)
    return docs


def delete_faiss_document(
    doc_name: str,
    user_id: str = "guest_user_default",
) -> bool:
    user_dir = _user_faiss_dir(user_id)
    slug = _safe_doc_slug(doc_name)
    removed = False
    for ext in (".faiss", ".npy", ".chunks.json"):
        p = user_dir / f"{slug}{ext}"
        if p.exists():
            try:
                p.unlink()
                removed = True
            except Exception:
                pass
    return removed


async def search_faiss_chunks(
    query: str,
    doc_name: str,
    top_k: int = 15,
    user_id: str = "guest_user_default",
) -> Tuple[List[Dict[str, Any]], str]:
    user_dir = _user_faiss_dir(user_id)
    slug = _safe_doc_slug(doc_name)
    index_path = user_dir / f"{slug}.faiss"
    meta_path = user_dir / f"{slug}.chunks.json"
    if not meta_path.exists():
        return [], "none"

    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        chunks = meta.get("chunks", [])
        if not chunks:
            return [], "none"

        q_vecs, embed_model = await generate_embeddings_batch([query], task_type="RETRIEVAL_QUERY")
        q_mat = _normalize_vec(np.array(q_vecs, dtype="float32"))
        k = min(top_k, len(chunks))

        hits: List[Dict[str, Any]] = []
        if faiss_mod is not None and index_path.exists():
            index: Any = faiss_mod.read_index(str(index_path))
            scores, indices = index.search(q_mat, k)
            for rank_pos, idx in enumerate(indices[0]):
                if 0 <= int(idx) < len(chunks):
                    c = dict(chunks[int(idx)])
                    c["denseScore"] = round(float(scores[0][rank_pos]), 4)
                    hits.append(c)
        elif index_path.with_suffix(".npy").exists():
            mat = np.load(str(index_path.with_suffix(".npy")))
            sims = cast(List[float], (mat @ q_mat[0]).tolist())
            ranked = sorted(enumerate(sims), key=lambda x: x[1], reverse=True)[:k]
            for idx, score in ranked:
                c = dict(chunks[idx])
                c["denseScore"] = round(float(score), 4)
                hits.append(c)

        return hits, embed_model
    except Exception:
        return [], "none"


# =========================================================
# CLOUD & PGVECTOR CONNECTORS (QDRANT / PINECONE / PGVECTOR)
# =========================================================


def _pg_dsn(endpoint_url: str = "") -> str:
    raw = (endpoint_url or "").strip() or (settings.DATABASE_URL or "").strip()
    if raw.startswith("postgresql+asyncpg://"):
        raw = "postgresql://" + raw[len("postgresql+asyncpg://") :]
    elif raw.startswith("postgres+asyncpg://"):
        raw = "postgresql://" + raw[len("postgres+asyncpg://") :]
    elif raw.startswith("postgres://"):
        raw = "postgresql://" + raw[len("postgres://") :]
    return raw


def _safe_pg_table(collection: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_]", "_", (collection or "rag_document_chunks").strip())
    if not cleaned or cleaned[0].isdigit():
        cleaned = f"rag_{cleaned or 'document_chunks'}"
    return cleaned[:56]


def _pinecone_namespace(collection: str, user_id: str) -> str:
    base = (collection or "aura_documents").strip() or "aura_documents"
    return f"{base}__{_safe_user_slug(user_id)}"


def _qdrant_headers(api_key: str) -> Dict[str, str]:
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["api-key"] = api_key
    return headers


def _qdrant_user_filter(user_id: str, doc_name: Optional[str] = None) -> Dict[str, Any]:
    must: List[Dict[str, Any]] = [{"key": "user_id", "match": {"value": user_id}}]
    if doc_name:
        must.append({"key": "documentName", "match": {"value": doc_name}})
    return {"must": must}


def _external_registry_path(user_id: str, provider: str) -> pathlib.Path:
    prov = re.sub(r"[^a-z0-9_]", "_", (provider or "external").lower())
    return _user_faiss_dir(user_id) / f"_ext_{prov}_docs.json"


def _update_external_registry(
    user_id: str,
    provider: str,
    doc_name: str,
    doc_meta: Optional[Dict[str, Any]] = None,
    delete: bool = False,
) -> None:
    path = _external_registry_path(user_id, provider)
    try:
        items: Dict[str, Any] = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    except Exception:
        items = {}
    if delete:
        items.pop(doc_name, None)
    elif doc_meta is not None:
        items[doc_name] = doc_meta
    try:
        path.write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass


async def _ensure_pgvector_schema(conn: Any, table_name: str) -> None:
    await conn.execute("CREATE EXTENSION IF NOT EXISTS vector")
    await conn.execute(
        f"""
        CREATE TABLE IF NOT EXISTS {table_name} (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            document_name TEXT NOT NULL,
            page INTEGER NOT NULL DEFAULT 1,
            chunk_index INTEGER NOT NULL DEFAULT 0,
            chunk_text TEXT NOT NULL,
            source_url TEXT DEFAULT '',
            doc_meta JSONB DEFAULT '{{}}'::jsonb,
            embedding vector({EMBEDDING_DIM}) NOT NULL,
            created_at TIMESTAMPTZ DEFAULT NOW()
        )
        """
    )
    await conn.execute(
        f"CREATE INDEX IF NOT EXISTS idx_{table_name}_user_doc ON {table_name} (user_id, document_name)"
    )


async def test_vectordb_connection(provider: str, endpoint_url: str, api_key: str) -> Tuple[bool, str]:
    prov = (provider or "qdrant").lower()
    url = (endpoint_url or "").strip().rstrip("/")

    if prov == "pgvector":
        if asyncpg_mod is None:
            return False, "asyncpg package is not available on the backend."
        dsn = _pg_dsn(url)
        if not dsn:
            return False, "PostgreSQL connection URI is required for pgvector."
        conn: Any = None
        try:
            conn = await asyncpg_mod.connect(dsn, timeout=6.0)
            await conn.fetchval("SELECT 1")
            has_vec = await conn.fetchval("SELECT 1 FROM pg_available_extensions WHERE name = 'vector'")
            if not has_vec:
                return False, "Connected to PostgreSQL, but the 'pgvector' extension is not installed on that server."
            return True, "Connected to PostgreSQL pgvector. Local FAISS bypassed when active."
        except Exception as exc:
            return False, f"PostgreSQL pgvector connection error: {exc}"
        finally:
            if conn is not None:
                await conn.close()

    if not url:
        return False, "Endpoint URL is required."

    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            if prov == "qdrant":
                headers = {"api-key": api_key} if api_key else {}
                resp = await client.get(f"{url}/collections", headers=headers)
                if resp.status_code == 200:
                    cols = [c.get("name") for c in resp.json().get("result", {}).get("collections", [])]
                    return True, f"Connected to Qdrant ({len(cols)} collections). Local FAISS bypassed when active."
                return False, f"Qdrant returned HTTP {resp.status_code}: {resp.text[:160]}"

            if prov == "pinecone":
                if not api_key:
                    return False, "Pinecone API Key is required."
                headers = {"Api-Key": api_key, "Content-Type": "application/json"}
                resp = await client.post(f"{url}/describe_index_stats", headers=headers, json={})
                if resp.status_code == 200:
                    total = resp.json().get("totalVectorCount", 0)
                    return True, f"Connected to Pinecone ({total} vectors). Local FAISS bypassed when active."
                return False, f"Pinecone returned HTTP {resp.status_code}: {resp.text[:160]}"
    except Exception as exc:
        return False, f"Connection error: {exc}"

    return False, f"Unsupported Vector DB provider: {provider}"


async def upsert_chunks_to_vectordb(
    config: Dict[str, Any],
    doc_name: str,
    chunks: List[Dict[str, Any]],
    source_url: Optional[str] = None,
    user_id: str = "guest_user_default",
    extra_meta: Optional[Dict[str, Any]] = None,
) -> Tuple[bool, str, str]:
    provider = (config.get("provider") or "qdrant").lower()
    url = (config.get("endpointUrl") or "").strip().rstrip("/")
    api_key = config.get("apiKey") or ""
    collection = (config.get("collectionOrProject") or "aura_documents").strip() or "aura_documents"

    if not chunks:
        return False, "Skipped (no chunks)", "none"

    texts = [c.get("text", "") for c in chunks]
    vectors, embed_model = await generate_embeddings_batch(texts, task_type="RETRIEVAL_DOCUMENT")

    max_page = max((int(c.get("page", 1)) for c in chunks), default=1)
    total_words = sum((int(c.get("wordCount", len(c.get("text", "").split()))) for c in chunks), 0)
    doc_meta = dict(extra_meta or {})
    doc_meta.setdefault("name", doc_name)
    doc_meta.setdefault("pages", max_page)
    doc_meta.setdefault("words", total_words)
    doc_meta["chunksCount"] = len(chunks)
    doc_meta["embeddingModel"] = embed_model
    doc_meta["sourceUrl"] = source_url or doc_meta.get("sourceUrl", "")

    if provider == "pgvector":
        if asyncpg_mod is None:
            return False, "asyncpg unavailable", embed_model
        dsn = _pg_dsn(url)
        table_name = _safe_pg_table(config.get("collectionOrProject") or "rag_document_chunks")
        conn: Any = None
        try:
            conn = await asyncpg_mod.connect(dsn, timeout=10.0)
            await _ensure_pgvector_schema(conn, table_name)
            await conn.execute(
                f"DELETE FROM {table_name} WHERE user_id = $1 AND document_name = $2",
                user_id,
                doc_name,
            )
            doc_meta["vectorStore"] = f"PostgreSQL pgvector ({table_name} • FAISS Off)"
            doc_meta["status"] = f"Indexed ({doc_meta['vectorStore']})"
            rows = []
            meta_json = json.dumps(doc_meta, ensure_ascii=False)
            for idx, chunk in enumerate(chunks):
                row_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, f"{user_id}:{doc_name}:{chunk.get('id', idx)}"))
                vec_lit = "[" + ",".join(f"{float(v):.6f}" for v in vectors[idx]) + "]"
                rows.append(
                    (
                        row_id,
                        user_id,
                        doc_name,
                        int(chunk.get("page", 1)),
                        idx,
                        chunk.get("text", ""),
                        source_url or "",
                        meta_json if idx == 0 else "{}",
                        vec_lit,
                    )
                )
            await conn.executemany(
                f"""
                INSERT INTO {table_name}
                    (id, user_id, document_name, page, chunk_index, chunk_text, source_url, doc_meta, embedding)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::vector)
                """,
                rows,
            )
            _update_external_registry(user_id, "pgvector", doc_name, doc_meta=doc_meta)
            return True, doc_meta["vectorStore"], embed_model
        except Exception as exc:
            return False, f"pgvector error: {exc}", embed_model
        finally:
            if conn is not None:
                await conn.close()

    if not url:
        return False, "Skipped (missing endpoint)", embed_model

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            if provider == "qdrant":
                headers = _qdrant_headers(api_key)
                col_resp = await client.get(f"{url}/collections/{collection}", headers=headers)
                if col_resp.status_code == 404:
                    await client.put(
                        f"{url}/collections/{collection}",
                        headers=headers,
                        json={"vectors": {"size": len(vectors[0]), "distance": "Cosine"}},
                    )
                # Ensure user_id / documentName payload indexes exist for fast strict per-user isolation
                for field_name in ("user_id", "documentName"):
                    await client.put(
                        f"{url}/collections/{collection}/index",
                        headers=headers,
                        json={"field_name": field_name, "field_schema": "keyword"},
                    )

                # Clear stale points for same (user_id, documentName) before inserting
                await client.post(
                    f"{url}/collections/{collection}/points/delete?wait=true",
                    headers=headers,
                    json={"filter": _qdrant_user_filter(user_id, doc_name)},
                )

                label = f"Qdrant Cloud ({collection} • FAISS Off)"
                doc_meta["vectorStore"] = label
                doc_meta["status"] = f"Indexed ({label})"

                batch_size = 50
                for start in range(0, len(chunks), batch_size):
                    points = []
                    for idx in range(start, min(start + batch_size, len(chunks))):
                        chunk = chunks[idx]
                        point_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, f"{user_id}:{doc_name}:{chunk.get('id', idx)}"))
                        payload_obj: Dict[str, Any] = {
                            "user_id": user_id,
                            "documentName": doc_name,
                            "page": int(chunk.get("page", 1)),
                            "chunkIndex": idx,
                            "chunkId": chunk.get("id", f"chunk-{idx}"),
                            "text": chunk.get("text", ""),
                            "sourceUrl": source_url or "",
                        }
                        if idx == 0:
                            payload_obj["docMeta"] = doc_meta
                        points.append({"id": point_id, "vector": vectors[idx], "payload": payload_obj})
                    up_resp = await client.put(
                        f"{url}/collections/{collection}/points?wait=true",
                        headers=headers,
                        json={"points": points},
                    )
                    if up_resp.status_code not in (200, 201):
                        return False, f"Qdrant upsert HTTP {up_resp.status_code}", embed_model

                _update_external_registry(user_id, "qdrant", doc_name, doc_meta=doc_meta)
                return True, label, embed_model

            if provider == "pinecone":
                headers = {"Api-Key": api_key, "Content-Type": "application/json"}
                ns = _pinecone_namespace(collection, user_id)
                label = f"Pinecone ({collection} • FAISS Off)"
                doc_meta["vectorStore"] = label
                doc_meta["status"] = f"Indexed ({label})"

                batch_size = 50
                for start in range(0, len(chunks), batch_size):
                    batch_vecs = []
                    for idx in range(start, min(start + batch_size, len(chunks))):
                        chunk = chunks[idx]
                        batch_vecs.append(
                            {
                                "id": f"{_safe_doc_slug(doc_name)}::{chunk.get('id', idx)}",
                                "values": vectors[idx],
                                "metadata": {
                                    "user_id": user_id,
                                    "documentName": doc_name,
                                    "page": int(chunk.get("page", 1)),
                                    "chunkIndex": idx,
                                    "text": (chunk.get("text", ""))[:3500],
                                    "sourceUrl": source_url or "",
                                },
                            }
                        )
                    payload: Dict[str, Any] = {"vectors": batch_vecs, "namespace": ns}
                    up_resp = await client.post(f"{url}/vectors/upsert", headers=headers, json=payload)
                    if up_resp.status_code not in (200, 201):
                        return False, f"Pinecone upsert HTTP {up_resp.status_code}", embed_model

                _update_external_registry(user_id, "pinecone", doc_name, doc_meta=doc_meta)
                return True, label, embed_model
    except Exception as exc:
        return False, str(exc), embed_model

    return False, f"Provider '{provider}' unavailable", embed_model


async def search_vectordb_chunks(
    config: Dict[str, Any],
    query: str,
    doc_name: Optional[str] = None,
    top_k: int = 15,
    user_id: str = "guest_user_default",
) -> Optional[List[Dict[str, Any]]]:
    provider = (config.get("provider") or "qdrant").lower()
    url = (config.get("endpointUrl") or "").strip().rstrip("/")
    api_key = config.get("apiKey") or ""
    collection = (config.get("collectionOrProject") or "aura_documents").strip() or "aura_documents"

    try:
        q_vecs, _ = await generate_embeddings_batch([query], task_type="RETRIEVAL_QUERY")
        q_vec = q_vecs[0]

        if provider == "pgvector":
            if asyncpg_mod is None:
                return None
            dsn = _pg_dsn(url)
            table_name = _safe_pg_table(config.get("collectionOrProject") or "rag_document_chunks")
            conn: Any = None
            try:
                conn = await asyncpg_mod.connect(dsn, timeout=8.0)
                q_lit = "[" + ",".join(f"{float(v):.6f}" for v in q_vec) + "]"
                if doc_name:
                    rows = await conn.fetch(
                        f"""
                        SELECT id, page, chunk_text, source_url,
                               1.0 - (embedding <=> $1::vector) AS similarity
                        FROM {table_name}
                        WHERE user_id = $2 AND document_name = $3
                        ORDER BY embedding <=> $1::vector
                        LIMIT $4
                        """,
                        q_lit,
                        user_id,
                        doc_name,
                        top_k,
                    )
                else:
                    rows = await conn.fetch(
                        f"""
                        SELECT id, page, chunk_text, source_url,
                               1.0 - (embedding <=> $1::vector) AS similarity
                        FROM {table_name}
                        WHERE user_id = $2
                        ORDER BY embedding <=> $1::vector
                        LIMIT $3
                        """,
                        q_lit,
                        user_id,
                        top_k,
                    )
                return [
                    {
                        "id": str(r["id"]),
                        "page": int(r["page"] or 1),
                        "text": str(r["chunk_text"] or ""),
                        "sourceUrl": str(r["source_url"] or ""),
                        "denseScore": round(float(r["similarity"] or 0.0), 4),
                    }
                    for r in rows
                    if r["chunk_text"]
                ]
            except Exception:
                return None
            finally:
                if conn is not None:
                    await conn.close()

        if not url:
            return None

        async with httpx.AsyncClient(timeout=10.0) as client:
            if provider == "qdrant":
                headers = _qdrant_headers(api_key)
                qdrant_body: Dict[str, Any] = {
                    "vector": q_vec,
                    "limit": top_k,
                    "with_payload": True,
                    "filter": _qdrant_user_filter(user_id, doc_name),
                }
                resp = await client.post(f"{url}/collections/{collection}/points/search", headers=headers, json=qdrant_body)
                if resp.status_code == 200:
                    results = resp.json().get("result", [])
                    return [
                        {
                            "id": str((r.get("payload") or {}).get("chunkId") or r.get("id", "")),
                            "page": (r.get("payload") or {}).get("page", 1),
                            "text": (r.get("payload") or {}).get("text", ""),
                            "sourceUrl": (r.get("payload") or {}).get("sourceUrl", ""),
                            "denseScore": round(float(r.get("score", 0.0)), 4),
                        }
                        for r in results
                        if (r.get("payload") or {}).get("text")
                    ]

            if provider == "pinecone":
                headers = {"Api-Key": api_key, "Content-Type": "application/json"}
                ns = _pinecone_namespace(collection, user_id)
                pinecone_filter: Dict[str, Any] = {"user_id": {"$eq": user_id}}
                if doc_name:
                    pinecone_filter["documentName"] = {"$eq": doc_name}
                pinecone_body: Dict[str, Any] = {
                    "vector": q_vec,
                    "topK": top_k,
                    "namespace": ns,
                    "includeMetadata": True,
                    "filter": pinecone_filter,
                }
                resp = await client.post(f"{url}/query", headers=headers, json=pinecone_body)
                if resp.status_code == 200:
                    matches = resp.json().get("matches", [])
                    return [
                        {
                            "id": str(m.get("id", "")).split("::")[-1],
                            "page": (m.get("metadata") or {}).get("page", 1),
                            "text": (m.get("metadata") or {}).get("text", ""),
                            "sourceUrl": (m.get("metadata") or {}).get("sourceUrl", ""),
                            "denseScore": round(float(m.get("score", 0.0)), 4),
                        }
                        for m in matches
                        if (m.get("metadata") or {}).get("text")
                    ]
    except Exception:
        return None

    return None


async def fetch_vectordb_document_chunks(
    config: Dict[str, Any],
    doc_name: str,
    user_id: str = "guest_user_default",
    limit: int = 200,
) -> List[Dict[str, Any]]:
    """
    Loads chunks for a specific user's document directly from external Vector DB
    (pgvector / Qdrant / Pinecone) so no document content needs to sit in backend RAM.
    """
    provider = (config.get("provider") or "qdrant").lower()
    url = (config.get("endpointUrl") or "").strip().rstrip("/")
    api_key = config.get("apiKey") or ""
    collection = (config.get("collectionOrProject") or "aura_documents").strip() or "aura_documents"

    if provider == "pgvector" and asyncpg_mod is not None:
        dsn = _pg_dsn(url)
        table_name = _safe_pg_table(config.get("collectionOrProject") or "rag_document_chunks")
        conn: Any = None
        try:
            conn = await asyncpg_mod.connect(dsn, timeout=8.0)
            rows = await conn.fetch(
                f"""
                SELECT id, page, chunk_index, chunk_text, source_url
                FROM {table_name}
                WHERE user_id = $1 AND document_name = $2
                ORDER BY chunk_index ASC
                LIMIT $3
                """,
                user_id,
                doc_name,
                limit,
            )
            return [
                {
                    "id": str(r["id"]),
                    "page": int(r["page"] or 1),
                    "text": str(r["chunk_text"] or ""),
                    "sourceUrl": str(r["source_url"] or ""),
                }
                for r in rows
                if r["chunk_text"]
            ]
        except Exception:
            return []
        finally:
            if conn is not None:
                await conn.close()

    if not url:
        return []

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            if provider == "qdrant":
                resp = await client.post(
                    f"{url}/collections/{collection}/points/scroll",
                    headers=_qdrant_headers(api_key),
                    json={
                        "filter": _qdrant_user_filter(user_id, doc_name),
                        "limit": limit,
                        "with_payload": True,
                        "with_vector": False,
                    },
                )
                if resp.status_code == 200:
                    pts = (resp.json().get("result") or {}).get("points", [])
                    pts.sort(key=lambda p: int((p.get("payload") or {}).get("chunkIndex", 0)))
                    return [
                        {
                            "id": str((p.get("payload") or {}).get("chunkId") or p.get("id", "")),
                            "page": int((p.get("payload") or {}).get("page", 1)),
                            "text": str((p.get("payload") or {}).get("text", "")),
                            "sourceUrl": str((p.get("payload") or {}).get("sourceUrl", "")),
                        }
                        for p in pts
                        if (p.get("payload") or {}).get("text")
                    ]

            if provider == "pinecone":
                hits = await search_vectordb_chunks(
                    config,
                    query=doc_name,
                    doc_name=doc_name,
                    top_k=min(limit, 50),
                    user_id=user_id,
                )
                return hits or []
    except Exception:
        return []

    return []


async def list_vectordb_documents(
    config: Dict[str, Any],
    user_id: str = "guest_user_default",
) -> List[Dict[str, Any]]:
    provider = (config.get("provider") or "qdrant").lower()
    url = (config.get("endpointUrl") or "").strip().rstrip("/")
    api_key = config.get("apiKey") or ""
    collection = (config.get("collectionOrProject") or "aura_documents").strip() or "aura_documents"

    if provider == "pgvector" and asyncpg_mod is not None:
        dsn = _pg_dsn(url)
        table_name = _safe_pg_table(config.get("collectionOrProject") or "rag_document_chunks")
        conn: Any = None
        try:
            conn = await asyncpg_mod.connect(dsn, timeout=8.0)
            rows = await conn.fetch(
                f"""
                SELECT document_name,
                       COUNT(*) AS chunks_count,
                       MAX(page) AS pages_count,
                       MAX(doc_meta::text) FILTER (WHERE doc_meta::text <> '{{}}') AS meta_json
                FROM {table_name}
                WHERE user_id = $1
                GROUP BY document_name
                """,
                user_id,
            )
            docs: List[Dict[str, Any]] = []
            for r in rows:
                dm: Dict[str, Any] = {}
                if r["meta_json"]:
                    try:
                        dm = json.loads(r["meta_json"])
                    except Exception:
                        dm = {}
                docs.append(
                    {
                        "id": dm.get("id") or f"pgvec_{_safe_doc_slug(r['document_name'])}",
                        "name": r["document_name"],
                        "size": dm.get("size") or f"{r['chunks_count']} chunks",
                        "pages": int(dm.get("pages") or r["pages_count"] or 1),
                        "words": int(dm.get("words") or 0),
                        "chunksCount": int(dm.get("chunksCount") or r["chunks_count"] or 0),
                        "hasChartData": bool(dm.get("hasChartData", False)),
                        "status": dm.get("status") or f"Indexed (PostgreSQL pgvector)",
                        "vectorStore": dm.get("vectorStore") or f"PostgreSQL pgvector ({table_name} • FAISS Off)",
                        "embeddingModel": dm.get("embeddingModel") or "local:hash-ngram-768",
                        "sourceUrl": dm.get("sourceUrl") or "",
                        "summary": dm.get("summary") or f"Stored in PostgreSQL pgvector ({table_name}).",
                        "previewSnippet": dm.get("previewSnippet") or "",
                        "timestamp": int(dm.get("timestamp") or 0),
                    }
                )
            docs.sort(key=lambda d: int(d.get("timestamp", 0)), reverse=True)
            return docs
        except Exception:
            pass
        finally:
            if conn is not None:
                await conn.close()

    if provider == "qdrant" and url:
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    f"{url}/collections/{collection}/points/scroll",
                    headers=_qdrant_headers(api_key),
                    json={
                        "filter": _qdrant_user_filter(user_id),
                        "limit": 250,
                        "with_payload": True,
                        "with_vector": False,
                    },
                )
                if resp.status_code == 200:
                    pts = (resp.json().get("result") or {}).get("points", [])
                    grouped: Dict[str, Dict[str, Any]] = {}
                    for p in pts:
                        pl = p.get("payload") or {}
                        dname = str(pl.get("documentName") or "")
                        if not dname:
                            continue
                        if pl.get("docMeta") and isinstance(pl["docMeta"], dict):
                            grouped[dname] = dict(pl["docMeta"])
                        elif dname not in grouped:
                            grouped[dname] = {
                                "id": f"qdrant_{_safe_doc_slug(dname)}",
                                "name": dname,
                                "size": "Qdrant Cloud",
                                "pages": int(pl.get("page", 1)),
                                "chunksCount": 1,
                                "status": f"Indexed (Qdrant Cloud • {collection})",
                                "vectorStore": f"Qdrant Cloud ({collection} • FAISS Off)",
                                "summary": str(pl.get("text", ""))[:220],
                                "timestamp": 0,
                            }
                    if grouped:
                        res_list = list(grouped.values())
                        res_list.sort(key=lambda d: int(d.get("timestamp", 0)), reverse=True)
                        return res_list
        except Exception:
            pass

    reg_path = _external_registry_path(user_id, provider)
    if reg_path.exists():
        try:
            items = json.loads(reg_path.read_text(encoding="utf-8"))
            res_list = list(items.values())
            res_list.sort(key=lambda d: int(d.get("timestamp", 0)), reverse=True)
            return res_list
        except Exception:
            return []
    return []


async def delete_vectordb_document(
    config: Dict[str, Any],
    doc_name: str,
    user_id: str = "guest_user_default",
) -> bool:
    provider = (config.get("provider") or "qdrant").lower()
    url = (config.get("endpointUrl") or "").strip().rstrip("/")
    api_key = config.get("apiKey") or ""
    collection = (config.get("collectionOrProject") or "aura_documents").strip() or "aura_documents"

    deleted = False
    if provider == "pgvector" and asyncpg_mod is not None:
        dsn = _pg_dsn(url)
        table_name = _safe_pg_table(config.get("collectionOrProject") or "rag_document_chunks")
        conn: Any = None
        try:
            conn = await asyncpg_mod.connect(dsn, timeout=8.0)
            res = await conn.execute(
                f"DELETE FROM {table_name} WHERE user_id = $1 AND document_name = $2",
                user_id,
                doc_name,
            )
            deleted = not str(res).endswith(" 0")
        except Exception:
            deleted = False
        finally:
            if conn is not None:
                await conn.close()

    elif provider == "qdrant" and url:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    f"{url}/collections/{collection}/points/delete?wait=true",
                    headers=_qdrant_headers(api_key),
                    json={"filter": _qdrant_user_filter(user_id, doc_name)},
                )
                deleted = resp.status_code in (200, 202)
        except Exception:
            deleted = False

    elif provider == "pinecone" and url:
        try:
            ns = _pinecone_namespace(collection, user_id)
            headers = {"Api-Key": api_key, "Content-Type": "application/json"}
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    f"{url}/vectors/delete",
                    headers=headers,
                    json={
                        "namespace": ns,
                        "filter": {"user_id": {"$eq": user_id}, "documentName": {"$eq": doc_name}},
                    },
                )
                deleted = resp.status_code == 200
        except Exception:
            deleted = False

    _update_external_registry(user_id, provider, doc_name, delete=True)
    return deleted


# =========================================================
# HYBRID BM25 + RECIPROCAL RANK FUSION (RRF) & VALIDATION
# =========================================================


def _tokenize_terms(text: str) -> List[str]:
    stop = {"the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "what", "when", "where", "how", "which", "about", "into", "your", "have", "has"}
    return [t for t in re.findall(r"[a-zA-Z0-9_-]{2,}", (text or "").lower()) if t not in stop]


def bm25_rank_chunks(query: str, chunks: List[Dict[str, Any]], top_k: int = 15) -> List[Dict[str, Any]]:
    if not chunks:
        return []
    q_terms = _tokenize_terms(query)
    if not q_terms:
        return []

    n_docs = len(chunks)
    tokenized_docs = [_tokenize_terms(c.get("text", "")) for c in chunks]
    avgdl = sum(len(d) for d in tokenized_docs) / max(1, n_docs)

    df: Dict[str, int] = {}
    for term in set(q_terms):
        df[term] = sum(1 for doc_toks in tokenized_docs if term in doc_toks)

    k1 = 1.5
    b = 0.75
    scored: List[Dict[str, Any]] = []
    for idx, c in enumerate(chunks):
        doc_toks = tokenized_docs[idx]
        dl = len(doc_toks) or 1
        score = 0.0
        for term in q_terms:
            tf = doc_toks.count(term)
            if tf == 0:
                continue
            idf = math.log((n_docs - df.get(term, 0) + 0.5) / (df.get(term, 0) + 0.5) + 1.0)
            denom = tf + k1 * (1.0 - b + b * (dl / max(1.0, avgdl)))
            score += idf * ((tf * (k1 + 1.0)) / denom)
        if score > 0:
            item = dict(c)
            item["bm25Score"] = round(score, 4)
            scored.append(item)

    scored.sort(key=lambda x: x["bm25Score"], reverse=True)
    return scored[:top_k]


def _is_broad_summary_query(query: str) -> bool:
    q = (query or "").lower()
    return any(
        kw in q
        for kw in (
            "summarize entire",
            "summarize the entire",
            "summarize the whole",
            "summarize whole",
            "summarize this document",
            "summarize uploaded",
            "describe this document",
            "describe the document",
            "describe the uploaded",
            "full summary",
            "overall summary",
            "structured summary",
            "entire document",
            "all sections",
            "key takeaways",
            "executive summary",
        )
    )


def _score_phrase_and_entity_rerank(query: str, chunk: Dict[str, Any]) -> float:
    """
    Deterministic local cross-scoring between query and chunk text:
      - Exact n-gram / bigram phrase overlap
      - Distinct query term coverage & tight sentence/clause proximity
      - Year, numeric/currency intent, and modifier alignment
    Returns a normalized relevance score in [0.0, 1.0].
    """
    text = chunk.get("text", "") or ""
    if not text or not query:
        return 0.0

    q_lower = query.lower()
    t_lower = text.lower()
    q_terms = _tokenize_terms(query)
    if not q_terms:
        return min(1.0, float(chunk.get("denseScore", 0.0)))

    unique_q = list(dict.fromkeys(q_terms))
    t_tokens = _tokenize_terms(text)
    t_set = set(t_tokens)

    # 1. Distinct query term coverage
    matched_terms = [t for t in unique_q if t in t_set]
    coverage = len(matched_terms) / len(unique_q)

    # 2. Exact bigram & trigram phrase hits in chunk text
    phrase_hits = 0
    phrase_total = 0
    for n in (2, 3):
        if len(q_terms) >= n:
            for i in range(len(q_terms) - n + 1):
                phrase_total += 1
                gram = " ".join(q_terms[i : i + n])
                if gram in t_lower:
                    phrase_hits += 1
    phrase_score = (phrase_hits / phrase_total) if phrase_total > 0 else coverage

    # 3. Minimum sentence / clause co-occurrence density
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", t_lower) if s.strip()]
    best_sent_cov = 0.0
    for sent in sentences:
        sent_toks = set(_tokenize_terms(sent))
        if not sent_toks:
            continue
        scov = sum(1 for t in unique_q if t in sent_toks) / len(unique_q)
        if scov > best_sent_cov:
            best_sent_cov = scov

    # 4. Exact entity / year / quantitative answer cues
    q_years = set(re.findall(r"\b(?:19|20)\d{2}\b", q_lower))
    t_years = set(re.findall(r"\b(?:19|20)\d{2}\b", t_lower))
    year_adj = 0.0
    if q_years:
        if q_years & t_years:
            year_adj += 0.22
        elif t_years:
            # Penalize chunk citing a conflicting year without mentioning the target year
            year_adj -= 0.18

    quant_query = bool(re.search(r"\b(how much|cost|price|pricing|fee|salary|rate|percent|revenue|limit|quota|latency|rps)\b|\$|%", q_lower))
    has_numbers = bool(re.search(r"(?:\$\s*\d|\b\d+(?:\.\d+)?%|\b\d{2,}\b)", t_lower))
    quant_adj = 0.12 if (quant_query and has_numbers) else 0.0

    dense_norm = min(1.0, max(0.0, float(chunk.get("denseScore", 0.0))))
    rrf_norm = min(1.0, float(chunk.get("rrfScore", 0.0)) * 30.0)

    raw = (
        0.34 * best_sent_cov
        + 0.24 * coverage
        + 0.22 * phrase_score
        + 0.12 * dense_norm
        + 0.08 * rrf_norm
        + year_adj
        + quant_adj
    )
    return round(min(0.9999, max(0.0001, raw)), 4)


async def _cohere_rerank(
    query: str,
    candidates: List[Dict[str, Any]],
    api_key: str,
) -> Optional[Dict[int, float]]:
    """Calls Cohere Rerank v2 endpoint (/v2/rerank) and returns {index: relevance_score}."""
    docs = [str(c.get("text", ""))[:1800] for c in candidates]
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                "https://api.cohere.com/v2/rerank",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": "rerank-v3.5",
                    "query": query,
                    "documents": docs,
                    "top_n": len(docs),
                },
            )
            if resp.status_code != 200:
                return None
            results = resp.json().get("results") or []
            return {
                int(item["index"]): float(item["relevance_score"])
                for item in results
                if isinstance(item, dict) and "index" in item and "relevance_score" in item
            }
    except Exception:
        return None


async def _llm_batch_rerank(
    query: str,
    candidates: List[Dict[str, Any]],
    api_key: Optional[str],
) -> Optional[Dict[int, float]]:
    """
    Lightweight single-shot JSON reranker using Gemini when available and healthy.
    Returns {candidate_idx: score in 0..1} or None on network/timeout fallback.
    """
    if not api_key or genai_mod is None or len(candidates) <= 1:
        return None
    eid = "gemini:gemini-2.5-flash"
    if not await llm_load_balancer.is_available(eid, "gemini"):
        return None

    numbered = "\n".join(
        f"[{i}] (Page {c.get('page', 1)}): {str(c.get('text', ''))[:320].replace(chr(10), ' ')}"
        for i, c in enumerate(candidates[:15])
    )
    prompt = (
        "Score each passage's exact relevance (0.0 to 1.0) to answer the question below. "
        "Return strict JSON only: {\"scores\": [{\"index\": 0, \"score\": 0.92}, ...]}.\n\n"
        f"QUESTION: {query}\n\nPASSAGES:\n{numbered}\n\nJSON:"
    )
    try:
        import asyncio
        client = genai_mod.Client(api_key=api_key)
        resp = await asyncio.wait_for(
            client.aio.models.generate_content(model="gemini-2.5-flash", contents=prompt),
            timeout=6.0,
        )
        raw_txt = (getattr(resp, "text", None) or "").strip()
        match = re.search(r"\{[\s\S]*\}", raw_txt)
        if not match:
            return None
        parsed = json.loads(match.group(0))
        items = parsed.get("scores") if isinstance(parsed, dict) else None
        if not isinstance(items, list):
            return None
        scores: Dict[int, float] = {}
        for it in items:
            if isinstance(it, dict) and "index" in it and "score" in it:
                idx = int(it["index"])
                if 0 <= idx < len(candidates):
                    scores[idx] = max(0.0, min(1.0, float(it["score"])))
        return scores or None
    except Exception:
        return None


async def rerank_chunks(
    query: str,
    candidates: List[Dict[str, Any]],
    top_k: int = 6,
    user_id: str = "guest_user_default",
    enable_llm_rerank: bool = True,
) -> Tuple[List[Dict[str, Any]], str]:
    """
    Stage 2 Neural/Cross-Attention Reranker:
      1. Cohere Rerank v3.5 if user connected a Cohere BYOK key
      2. Fast Gemini batch cross-check blended with local phrase/entity scoring
      3. Deterministic Cross-Attention Lexical/Proximity/Entity fallback (always active offline)
    """
    if not candidates:
        return [], "None"

    pool = [dict(c) for c in candidates]
    local_scores = [_score_phrase_and_entity_rerank(query, c) for c in pool]
    reranker_label = "Cross-Attention Lexical + Entity"
    external_scores: Optional[Dict[int, float]] = None

    # 1. Try Cohere Rerank if BYOK key exists
    try:
        from app.core.byok_store import get_active_byok_secret
        cohere_sec = await get_active_byok_secret([user_id], "cohere")
        if cohere_sec and cohere_sec.get("apiKey"):
            external_scores = await _cohere_rerank(query, pool, cohere_sec["apiKey"])
            if external_scores:
                reranker_label = "Cohere Rerank v3.5 (BYOK)"
    except Exception:
        external_scores = None

    # 2. Try fast single-shot Gemini reranker when enabled and Cohere wasn't used
    if external_scores is None and enable_llm_rerank and settings.GEMINI_API_KEY:
        external_scores = await _llm_batch_rerank(query, pool, settings.GEMINI_API_KEY)
        if external_scores:
            reranker_label = "Gemini Cross-Check + Lexical"

    for i, item in enumerate(pool):
        if external_scores and i in external_scores:
            blended = 0.72 * external_scores[i] + 0.28 * local_scores[i]
        else:
            blended = local_scores[i]
        item["rerankScore"] = round(min(0.9999, max(0.0001, blended)), 4)

    pool.sort(key=lambda x: (float(x.get("rerankScore", 0.0)), float(x.get("rrfScore", 0.0))), reverse=True)

    # Prune low-relevance tail while preserving at least min(3, len(pool)) chunks
    if pool:
        best_score = float(pool[0].get("rerankScore", 0.0))
        cutoff = best_score * 0.35
        filtered = [c for idx, c in enumerate(pool) if idx < 3 or float(c.get("rerankScore", 0.0)) >= cutoff]
    else:
        filtered = pool

    return filtered[:top_k], reranker_label


def _is_analytical_eval_query(query: str) -> bool:
    q = (query or "").lower()
    return bool(
        re.search(
            r"\b(analy[sz]e|analysis|rate|rating|score|out of \d+|evaluat\w*|assess\w*|review|critique|strengths?|weakness\w*|gaps?|pros and cons|improve\w*|recommend\w*|fit for)\b",
            q,
        )
    )


async def hybrid_retrieve_chunks(
    query: str,
    doc_name: str,
    chunks: List[Dict[str, Any]],
    vdb_cfg: Optional[Dict[str, Any]] = None,
    top_k: int = 6,
    focus_page: Optional[int] = None,
    user_id: str = "guest_user_default",
    enable_llm_rerank: bool = True,
) -> Dict[str, Any]:
    """
    Production RAG Router (Strictly Isolated Per User):
      - Stage 1: Wide recall via Dense Semantic Hits (top 24) + BM25 Lexical Hits (top 24) fused with RRF
      - Stage 2: Multi-tier Cross-Attention Reranking -> returns top_k sharpest chunks + candidate pool
    """
    cloud_active = is_external_vectordb_active(vdb_cfg)
    source_chunks = list(chunks)
    if not source_chunks:
        if cloud_active and vdb_cfg is not None:
            source_chunks = await fetch_vectordb_document_chunks(vdb_cfg, doc_name, user_id=user_id)
        if not source_chunks:
            source_chunks = load_persisted_faiss_chunks(doc_name, user_id=user_id)

    working_chunks = [c for c in source_chunks if focus_page is None or int(c.get("page", 1)) == focus_page]
    if not working_chunks:
        working_chunks = list(source_chunks)

    is_analytical = _is_analytical_eval_query(query)
    effective_top_k = max(top_k, 10) if (is_analytical and focus_page is None) else top_k

    # Broad summary / overview across document: sample evenly across all pages/chunks
    if _is_broad_summary_query(query) and working_chunks and focus_page is None:
        if len(working_chunks) > effective_top_k:
            step = max(1, len(working_chunks) // effective_top_k)
            sampled = [dict(working_chunks[i]) for i in range(0, len(working_chunks), step)][:effective_top_k]
        else:
            sampled = [dict(c) for c in working_chunks]
        for s in sampled:
            s.setdefault("denseScore", 0.78)
            s.setdefault("rerankScore", 0.78)
        prov_label = ((vdb_cfg or {}).get("provider") or "cloud").upper() if cloud_active else "Local FAISS"
        return {
            "chunks": sampled,
            "allCandidates": sampled,
            "candidatesScanned": len(working_chunks),
            "rerankerUsed": "Stratified Full-Doc Coverage",
            "queryIntent": "analytical" if is_analytical else "summary",
            "vectorStoreUsed": (
                f"{prov_label} Cloud (FAISS Off)" if cloud_active else "Local FAISS (Stratified Full-Doc)"
            ),
            "embeddingModel": "stratified-sampling",
            "topSimilarity": 0.78,
        }

    recall_k = max(24, top_k * 3)
    dense_hits: List[Dict[str, Any]] = []
    embed_model = "local:hash-ngram-768"

    if cloud_active and vdb_cfg is not None:
        prov_name = (vdb_cfg.get("provider") or "cloud").lower()
        prov_label = "PostgreSQL pgvector" if prov_name == "pgvector" else f"{prov_name.capitalize()} Cloud"
        vector_store_used = f"{prov_label} (FAISS Off)"
        cloud_res = await search_vectordb_chunks(vdb_cfg, query, doc_name=doc_name, top_k=recall_k, user_id=user_id)
        if cloud_res:
            dense_hits = cloud_res
            if not working_chunks:
                working_chunks = cloud_res
            embed_model = "gemini:text-embedding-004" if settings.GEMINI_API_KEY else "local:hash-ngram-768"
    else:
        vector_store_used = "Local FAISS (IndexFlatIP)"
        if not load_persisted_faiss_chunks(doc_name, user_id=user_id) and source_chunks:
            await upsert_chunks_to_faiss(doc_name, source_chunks, user_id=user_id)
        dense_hits, embed_model = await search_faiss_chunks(query, doc_name, top_k=recall_k, user_id=user_id)
        if focus_page is not None:
            dense_hits = [h for h in dense_hits if int(h.get("page", 1)) == focus_page]

    bm25_hits = bm25_rank_chunks(query, working_chunks, top_k=recall_k)

    # Stage 1: Reciprocal Rank Fusion (RRF) across wide recall candidates
    fused: Dict[str, Dict[str, Any]] = {}
    rrf_k = 60.0

    for rank, item in enumerate(dense_hits):
        key = str(item.get("id") or f"{item.get('page')}:{item.get('text', '')[:48]}")
        entry = dict(item)
        entry["rrfScore"] = 1.0 / (rrf_k + rank + 1)
        fused[key] = entry

    for rank, item in enumerate(bm25_hits):
        key = str(item.get("id") or f"{item.get('page')}:{item.get('text', '')[:48]}")
        if key in fused:
            fused[key]["rrfScore"] += 1.0 / (rrf_k + rank + 1)
            fused[key]["bm25Score"] = item.get("bm25Score", 0.0)
        else:
            entry = dict(item)
            entry["rrfScore"] = 1.0 / (rrf_k + rank + 1)
            entry.setdefault("denseScore", 0.0)
            fused[key] = entry

    rrf_ranked = sorted(fused.values(), key=lambda x: x.get("rrfScore", 0.0), reverse=True)
    candidate_pool = rrf_ranked[:max(20, effective_top_k * 2)]

    # For analytical/evaluation prompts, ensure stratified page coverage across the full document
    if is_analytical and working_chunks and focus_page is None:
        seen_keys = {str(c.get("id") or f"{c.get('page')}:{c.get('text', '')[:48]}") for c in candidate_pool}
        step = max(1, len(working_chunks) // effective_top_k)
        for c in working_chunks[::step]:
            ckey = str(c.get("id") or f"{c.get('page')}:{c.get('text', '')[:48]}")
            if ckey not in seen_keys:
                entry = dict(c)
                entry.setdefault("denseScore", 0.65)
                entry.setdefault("rrfScore", 0.015)
                candidate_pool.append(entry)
                seen_keys.add(ckey)

    # Stage 2: Cross-Attention Reranking
    reranked_pool, reranker_used = await rerank_chunks(
        query=query,
        candidates=candidate_pool,
        top_k=len(candidate_pool) or effective_top_k,
        user_id=user_id,
        enable_llm_rerank=enable_llm_rerank,
    )
    selected = reranked_pool[:effective_top_k]
    top_similarity = max(
        (max(float(c.get("denseScore", 0.0)), float(c.get("rerankScore", 0.0))) for c in selected),
        default=0.0,
    )

    return {
        "chunks": selected,
        "allCandidates": reranked_pool,
        "candidatesScanned": len(candidate_pool),
        "rerankerUsed": reranker_used,
        "queryIntent": "analytical" if is_analytical else "factual",
        "vectorStoreUsed": vector_store_used,
        "embeddingModel": embed_model,
        "topSimilarity": round(top_similarity, 4),
    }


# =========================================================
# MIDDLE LAYER: SENSITIVE & AMBIGUOUS HUMAN-IN-THE-LOOP
# =========================================================


SENSITIVE_RULES: List[Tuple[str, str, str]] = [
    (
        "credentials_secrets",
        "Credentials / API Secrets",
        r"(?i)\b(password|api[_ -]?key|secret[_ -]?key|private key|access[_ -]?token|whsec_|sk-proj-|sk-live|ghp_|AIza)\b",
    ),
    (
        "pii_identity",
        "Personal Identity (PII)",
        r"(?i)(\b\d{3}-\d{2}-\d{4}\b|\bssn\b|\bsocial security\b|\bpassport\b|\bdriver'?s license\b)",
    ),
    (
        "financial_payroll",
        "Confidential Payroll / Financial Records",
        r"(?i)\b(salary|compensation|payroll|bank account|routing number|iban|tax id|w-2|ebitda|confidential revenue)\b",
    ),
    (
        "legal_compliance",
        "Legal / Compliance / Privileged Data",
        r"(?i)\b(strictly confidential|attorney-client|nda\b|non-disclosure|hipaa|pci-dss|breach report|termination notice)\b",
    ),
]


_TRAILING_INCOMPLETE_WORDS = {
    "and",
    "or",
    "of",
    "for",
    "with",
    "about",
    "regarding",
    "the",
    "a",
    "an",
    "to",
    "in",
    "on",
    "at",
    "by",
    "from",
    "between",
    "is",
    "are",
    "was",
    "were",
    "what",
    "which",
    "who",
    "where",
    "when",
    "why",
    "how",
    "explain",
    "tell",
    "describe",
    "compare",
    "list",
    "show",
    "give",
}


def _is_unfinished_query(q_clean: str) -> bool:
    raw = (q_clean or "").strip()
    if not raw or len(raw) < 3:
        return True
    if raw.endswith(("...", "..", ",", ":", ";", "-", "/")):
        return True
    words = re.findall(r"[a-zA-Z0-9_]+", raw.lower())
    if not words:
        return True
    if words[-1] in _TRAILING_INCOMPLETE_WORDS and len(words) <= 6 and not raw.endswith("?"):
        return True
    if raw.endswith("?") and len(words) <= 2 and words[-1] in _TRAILING_INCOMPLETE_WORDS:
        return True
    return False


def detect_hitl_clarification(
    query: str,
    retrieved_chunks: List[Dict[str, Any]],
    top_similarity: float,
) -> Optional[Dict[str, Any]]:
    """
    Middle layer between Hybrid Retrieval and Answer Generation:
      Triggers HITL confirmation ONLY for:
        1. Very sensitive data (secrets/credentials, SSN/passport, payroll/bank, compliance, or targeted PII contact queries).
        2. Unfinished / incomplete queries (trailing words, '...', bare interrogatives, or single-word multi-page fragments).
      Normal complete questions proceed straight to answer generation without interrupting the user.
    """
    q_clean = (query or "").strip()
    q_lower = q_clean.lower()
    top_sim = float(retrieved_chunks[0].get("denseScore", 0.0)) if retrieved_chunks else 0.0
    relevant_for_sensitivity = [
        c
        for idx, c in enumerate(retrieved_chunks[:3])
        if idx == 0 or (float(c.get("denseScore", 0.0)) >= max(0.18, top_sim * 0.85) and float(c.get("bm25Score", 0.0)) > 0.0)
    ]
    combined_chunks_text = "\n".join(c.get("text", "") for c in relevant_for_sensitivity)
    scan_blob = f"{q_clean}\n{combined_chunks_text}"

    # 1. Very Sensitive Data / Policy Gate
    matched_categories: List[str] = []
    for _, label, pat in SENSITIVE_RULES:
        if re.search(pat, scan_blob):
            matched_categories.append(label)

    # Trigger email/phone PII only when the user actually asks for contact/email/phone details (avoid blocking normal resume summaries)
    if re.search(r"\b(email|mail|phone|mobile|contact|address|pii|personal)\b", q_lower):
        if re.search(r"(?i)\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b", combined_chunks_text) or re.search(
            r"\+?\d[\d\s\-().]{8,}\d", combined_chunks_text
        ):
            if "Personal Identity (PII)" not in matched_categories:
                matched_categories.append("Personal Identity (PII)")

    if matched_categories:
        cat_summary = ", ".join(matched_categories[:2])
        return {
            "id": f"hitl_sens_{uuid.uuid4().hex[:6]}",
            "hitlType": "sensitive",
            "prompt": f"Sensitive content detected ({cat_summary}). Choose how AuraAI should handle this answer:",
            "options": [
                {
                    "id": "redacted_summary",
                    "label": "Redacted & Safe Summary",
                    "description": "Masks sensitive tokens, emails, IDs, or credentials while answering your question.",
                    "recommended": True,
                },
                {
                    "id": "high_level_only",
                    "label": "High-Level Policy / Insights Only",
                    "description": "Summarizes conclusions and rules without quoting raw records or numbers.",
                },
                {
                    "id": "full_verified",
                    "label": "Include Full Verified Excerpts",
                    "description": "Explicitly allow exact cited document details in the generated answer.",
                },
            ],
            "allowCustomText": True,
        }

    # 2. Unfinished / Incomplete Query Gate (do not interrupt normal complete questions)
    if not retrieved_chunks:
        return None

    distinct_pages: List[Tuple[int, str]] = []
    seen_pages = set()
    for c in retrieved_chunks:
        pg = int(c.get("page", 1))
        if pg not in seen_pages:
            seen_pages.add(pg)
            preview_line = " ".join(
                line.strip() for line in c.get("text", "").splitlines() if line.strip() and not line.startswith("[Page")
            )[:95]
            distinct_pages.append((pg, preview_line or f"Section on Page {pg}"))

    q_terms = _tokenize_terms(q_clean)
    is_unfinished = _is_unfinished_query(q_clean)
    is_single_word_fragment = (
        len(q_terms) == 1
        and not _is_broad_summary_query(q_clean)
        and q_terms[0] not in {"summarize", "summary", "describe", "overview", "skills", "experience", "education"}
        and len(distinct_pages) >= 2
    )

    if is_unfinished or is_single_word_fragment:
        options = []
        for idx, (pg, preview) in enumerate(distinct_pages[:3]):
            options.append(
                {
                    "id": f"focus_page_{pg}",
                    "label": f"Focus on Page {pg}",
                    "description": f"{preview}...",
                    "recommended": idx == 0,
                }
            )
        options.append(
            {
                "id": "combine_all",
                "label": "Answer Across Full Document",
                "description": "Synthesize findings across all matching sections together.",
            }
        )
        return {
            "id": f"hitl_ambig_{uuid.uuid4().hex[:6]}",
            "hitlType": "ambiguous",
            "prompt": "Your query looks unfinished or brief. Please finish your thought or choose a section:",
            "options": options,
            "allowCustomText": True,
        }

    return None


def redact_sensitive_text(text: str) -> str:
    masked = text or ""
    masked = re.sub(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b", "[REDACTED_EMAIL]", masked)
    masked = re.sub(r"\b\d{3}-\d{2}-\d{4}\b", "[REDACTED_SSN]", masked)
    masked = re.sub(r"\b(?:sk-(?:proj-|live-)?|whsec_|ghp_|AIza)[A-Za-z0-9_-]{12,}\b", "[REDACTED_SECRET]", masked)
    masked = re.sub(r"\$\s?\d[\d,]*(?:\.\d+)?(?:\s?[kKmMbB])?", "[REDACTED_AMOUNT]", masked)
    return masked


def validate_rag_answer(
    answer: str,
    retrieved_chunks: List[Dict[str, Any]],
    top_similarity: float,
    query_intent: str = "factual",
) -> Dict[str, Any]:
    """
    Real uninflated faithfulness validation:
      - Sentence-level overlap against retrieved chunks
      - Numeric/percentage grounding verification (checks factual figures exist in source,
        while allowing explicit X/5 or X/10 rubric ratings in analytical evaluation mode)
    """
    context_text = "\n".join(c.get("text", "") for c in retrieved_chunks)
    if not answer or not context_text:
        return {"groundingScore": 0, "status": "Insufficient Context", "verifiedNumbers": True}

    ctx_lower = context_text.lower()
    ctx_terms = set(_tokenize_terms(context_text))

    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", answer) if len(s.strip()) > 20]
    if not sentences:
        sentences = [answer]

    supported_scores: List[float] = []
    for sent in sentences:
        terms = set(_tokenize_terms(sent))
        if not terms:
            continue
        overlap = sum(1 for t in terms if t in ctx_terms) / len(terms)
        supported_scores.append(overlap)

    lexical_support = (sum(supported_scores) / len(supported_scores)) if supported_scores else 0.0

    # Numeric entity verification (exempt explicit rubric ratings e.g. 4.3/5 in analytical mode)
    num_scan_text = (
        re.sub(r"\b\d+(?:\.\d+)?\s*(?:/|out of)\s*(?:5|10|100)\b", " ", answer, flags=re.I)
        if query_intent == "analytical"
        else answer
    )
    answer_nums = set(re.findall(r"\b\d+(?:\.\d+)?%?\b", num_scan_text))
    # Ignore trivial page/list numbers (1..10) when checking numeric hallucination
    significant_nums = {n for n in answer_nums if len(n.rstrip("%")) >= 2 or "%" in n or "." in n}
    num_ratio = 1.0
    if significant_nums:
        found_nums = sum(1 for n in significant_nums if n.lower() in ctx_lower)
        num_ratio = found_nums / len(significant_nums)

    raw_score = (0.6 * lexical_support + 0.25 * num_ratio + 0.15 * min(1.0, max(0.0, top_similarity))) * 100.0
    grounding_score = int(round(max(10.0, min(99.0, raw_score))))

    if grounding_score >= 70 and num_ratio >= 0.7:
        status_label = "Verified & Grounded in Source"
    elif grounding_score >= 45:
        status_label = "Partially Grounded (Review Excerpts)"
    else:
        status_label = "Low Source Confidence"

    return {
        "groundingScore": grounding_score,
        "status": status_label,
        "numericGroundingPercent": int(round(num_ratio * 100)),
    }


# =========================================================
# NOTION & CONFLUENCE WORKSPACE FETCHERS
# =========================================================


def _extract_notion_rich_text(rich_items: Any) -> str:
    if not isinstance(rich_items, list):
        return ""
    return "".join(str(item.get("plain_text", "")) for item in rich_items if isinstance(item, dict)).strip()


async def fetch_notion_pages(api_key: str, query: str = "", max_pages: int = 5) -> List[Dict[str, Any]]:
    if not api_key:
        raise ValueError("Notion Integration Token is required.")

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Notion-Version": "2022-06-28",
        "Content-Type": "application/json",
    }
    pages_out: List[Dict[str, Any]] = []

    async with httpx.AsyncClient(timeout=15.0) as client:
        search_payload: Dict[str, Any] = {
            "filter": {"value": "page", "property": "object"},
            "page_size": max_pages,
        }
        if query.strip():
            search_payload["query"] = query.strip()

        res = await client.post("https://api.notion.com/v1/search", headers=headers, json=search_payload)
        if res.status_code != 200:
            raise RuntimeError(f"Notion API error ({res.status_code}): {res.text[:200]}")

        for page in res.json().get("results", []):
            page_id = page.get("id", "")
            page_url = page.get("url", "")
            title = "Notion Page"
            props = page.get("properties") or {}
            for prop_val in props.values():
                if isinstance(prop_val, dict) and prop_val.get("type") == "title":
                    title_txt = _extract_notion_rich_text(prop_val.get("title"))
                    if title_txt:
                        title = title_txt
                        break

            blocks_res = await client.get(
                f"https://api.notion.com/v1/blocks/{page_id}/children?page_size=50",
                headers=headers,
            )
            lines = [f"[Page 1] {title}", f"Source: {page_url}"]
            if blocks_res.status_code == 200:
                for block in blocks_res.json().get("results", []):
                    btype = block.get("type")
                    bdata = block.get(btype) if isinstance(btype, str) else None
                    if isinstance(bdata, dict) and "rich_text" in bdata:
                        txt = _extract_notion_rich_text(bdata.get("rich_text"))
                        if txt:
                            lines.append(txt)

            pages_out.append(
                {
                    "id": page_id,
                    "title": title,
                    "url": page_url,
                    "content": "\n\n".join(lines),
                }
            )

    return pages_out


async def fetch_confluence_pages(
    base_url: str,
    api_token: str,
    email: str = "",
    space_key: str = "",
    max_pages: int = 5,
) -> List[Dict[str, Any]]:
    clean_base = (base_url or "").strip().rstrip("/")
    if not clean_base or not api_token:
        raise ValueError("Confluence Base URL and API Token are required.")

    api_root = clean_base if clean_base.endswith("/wiki") else f"{clean_base}/wiki"
    headers = {"Accept": "application/json"}
    auth = (email.strip(), api_token) if email.strip() else None
    if auth is None:
        headers["Authorization"] = f"Bearer {api_token}"

    params: Dict[str, Any] = {"limit": max_pages, "expand": "body.storage,_links"}
    if space_key.strip():
        params["spaceKey"] = space_key.strip()

    async with httpx.AsyncClient(timeout=15.0) as client:
        if auth is not None:
            res = await client.get(
                f"{api_root}/rest/api/content",
                params=params,
                headers=headers,
                auth=auth,
            )
        else:
            res = await client.get(
                f"{api_root}/rest/api/content",
                params=params,
                headers=headers,
            )
        if res.status_code != 200:
            raise RuntimeError(f"Confluence API error ({res.status_code}): {res.text[:200]}")

        pages_out: List[Dict[str, Any]] = []
        for item in res.json().get("results", []):
            title = item.get("title", "Confluence Page")
            webui = (item.get("_links") or {}).get("webui", "")
            page_url = f"{api_root}{webui}" if webui else clean_base
            raw_html = ((item.get("body") or {}).get("storage") or {}).get("value", "")
            plain_text = re.sub(r"<[^>]+>", " ", raw_html)
            plain_text = re.sub(r"\s+", " ", plain_text).strip()
            pages_out.append(
                {
                    "id": str(item.get("id", "")),
                    "title": title,
                    "url": page_url,
                    "content": f"[Page 1] {title}\nSource: {page_url}\n\n{plain_text}",
                }
            )
        return pages_out
