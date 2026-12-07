import importlib
import io
import math
import pathlib
import re
import time
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Header
from pydantic import BaseModel

from app.core.config import settings
from app.core.guardrails import guardrail_engine
from app.core.load_balancer import llm_load_balancer
from app.core.plugin_store import get_active_plugin_config
from app.core.redis_client import redis_client
from app.services.vector_rag import (
    delete_faiss_document,
    delete_vectordb_document,
    detect_hitl_clarification,
    fetch_confluence_pages,
    fetch_notion_pages,
    fetch_vectordb_document_chunks,
    hybrid_retrieve_chunks,
    is_external_vectordb_active,
    list_faiss_documents,
    list_vectordb_documents,
    load_persisted_faiss_chunks,
    redact_sensitive_text,
    rerank_chunks,
    upsert_chunks_to_faiss,
    upsert_chunks_to_vectordb,
    validate_rag_answer,
)
from app.services.knowledge_graph import (
    delete_document_kb,
    get_document_kb_meta,
    get_graph_boost_chunks,
    index_document_knowledge_graph,
    is_kb_plugin_enabled,
    list_document_kb_records,
    match_document_qa_memory,
    retrieve_from_document_graph,
)

router = APIRouter()

class QueryRequest(BaseModel):
    documentName: str
    query: str
    documentContent: Optional[str] = None
    chunks: Optional[List[Dict[str, Any]]] = None
    modelId: Optional[str] = "gemini-2.5-flash"
    hitlChoice: Optional[str] = None
    hitlCustomText: Optional[str] = None
    forceFresh: bool = False

class ValidateRequest(BaseModel):
    documentName: str
    query: str
    answer: str
    chunks: Optional[List[Dict[str, Any]]] = None


class WikiSyncRequest(BaseModel):
    provider: Optional[str] = None  # "notion" | "confluence"
    query: str = ""
    spaceKey: str = ""
    maxPages: int = 4


async def _doc_user_id(authorization: Optional[str]) -> str:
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


@router.get("/rag-status")
async def get_documents_rag_status(authorization: Optional[str] = Header(None)):
    uid = await _doc_user_id(authorization)
    vdb_cfg = await get_active_plugin_config(uid, "plug_vectordb")
    notion_cfg = await get_active_plugin_config(uid, "plug_notion")
    cloud_active = is_external_vectordb_active(vdb_cfg)
    prov = ((vdb_cfg or {}).get("provider") or "faiss").lower() if cloud_active else "faiss"
    default_col = "rag_document_chunks" if prov == "pgvector" else "aura_documents"
    kb_enabled = await is_kb_plugin_enabled(uid)
    return {
        "vectorDbConnected": cloud_active,
        "vectorDbProvider": prov,
        "vectorDbCollection": ((vdb_cfg or {}).get("collectionOrProject") or default_col) if cloud_active else "Disk IndexFlatIP",
        "faissEnabled": not cloud_active,
        "wikiSyncConnected": bool(notion_cfg and notion_cfg.get("apiKey")),
        "wikiProvider": (notion_cfg or {}).get("provider") or "notion",
        "knowledgeBaseEnabled": kb_enabled,
    }


async def _persist_chunks_to_active_store(
    uid: str,
    vdb_cfg: Optional[Dict[str, Any]],
    doc_name: str,
    chunks: List[Dict[str, Any]],
    source_url: str = "",
    extra_meta: Optional[Dict[str, Any]] = None,
) -> tuple[str, str]:
    """
    Converts chunks directly to embeddings and stores them inside the user's
    selected Vector DB (Qdrant / Pinecone / pgvector) or per-user Local FAISS disk index.
    Never retains document content in Python process RAM.
    """
    if is_external_vectordb_active(vdb_cfg) and vdb_cfg is not None:
        ok_up, v_label, embed_model = await upsert_chunks_to_vectordb(
            vdb_cfg,
            doc_name,
            chunks,
            source_url=source_url,
            user_id=uid,
            extra_meta=extra_meta,
        )
        if ok_up:
            return v_label, embed_model

    _, v_label, embed_model = await upsert_chunks_to_faiss(
        doc_name,
        chunks,
        source_url=source_url,
        user_id=uid,
        extra_meta=extra_meta,
    )
    return v_label, embed_model


@router.get("/list")
async def list_indexed_documents(authorization: Optional[str] = Header(None)):
    uid = await _doc_user_id(authorization)
    vdb_cfg = await get_active_plugin_config(uid, "plug_vectordb")
    if is_external_vectordb_active(vdb_cfg) and vdb_cfg is not None:
        docs = await list_vectordb_documents(vdb_cfg, user_id=uid)
    else:
        docs = list_faiss_documents(user_id=uid)

    kb_docs = list_document_kb_records(uid)
    kb_by_name = {d["name"]: d for d in kb_docs}
    seen = set()
    merged = []
    for d in docs:
        name = d.get("name", "")
        seen.add(name)
        kb_info = kb_by_name.get(name)
        if kb_info:
            merged.append({
                **d,
                "storageMode": kb_info.get("storageMode", "both"),
                "qaCount": kb_info.get("qaCount", 0),
                "entityCount": kb_info.get("entityCount", 0),
            })
        else:
            merged.append({**d, "storageMode": d.get("storageMode", "vector")})

    for kb_d in kb_docs:
        if kb_d["name"] not in seen:
            merged.append(kb_d)

    return {"success": True, "documents": merged}

def extract_chunks(text: str, chunk_size: int = 1100, overlap: int = 150) -> List[Dict[str, Any]]:
    """Chunks text into coherent segments with metadata and exact page mapping."""
    if not text:
        return []

    # If document has explicit [Page X] markers, chunk accurately by page
    if "[Page " in text:
        page_blocks = re.split(r'\[Page\s*(\d+)\]', text)
        chunks = []
        chunk_index = 0
        i = 1
        while i < len(page_blocks):
            p_num = int(page_blocks[i])
            p_text = page_blocks[i+1].strip() if i+1 < len(page_blocks) else ""
            raw_paras = [p.strip() for p in p_text.split("\n\n") if p.strip()]
            paras: List[str] = []
            for rp in raw_paras:
                if len(rp) > chunk_size and "\n" in rp:
                    paras.extend(line.strip() for line in rp.split("\n") if line.strip())
                else:
                    paras.append(rp)
            cur_chunk = ""
            for p in paras:
                if len(cur_chunk) + len(p) > chunk_size and len(cur_chunk) > 80:
                    chunks.append({
                        "id": f"chunk-{chunk_index}",
                        "page": p_num,
                        "text": cur_chunk.strip(),
                        "wordCount": len(cur_chunk.split())
                    })
                    chunk_index += 1
                    cur_chunk = p
                else:
                    cur_chunk = (cur_chunk + "\n\n" + p).strip()
            if cur_chunk.strip():
                chunks.append({
                    "id": f"chunk-{chunk_index}",
                    "page": p_num,
                    "text": cur_chunk.strip(),
                    "wordCount": len(cur_chunk.split())
                })
                chunk_index += 1
            i += 2
        if chunks:
            return chunks

    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    chunks = []
    current_chunk = ""
    current_page = 1
    chunk_index = 0

    for p in paragraphs:
        page_match = re.search(r'(?:\[Page\s*(\d+)\]|---\s*Page\s*(\d+)\s*---)', p, re.I)
        if page_match:
            current_page = int(page_match.group(1) or page_match.group(2))

        if len(current_chunk) + len(p) > chunk_size and len(current_chunk) > 100:
            chunks.append({
                "id": f"chunk-{chunk_index}",
                "page": current_page,
                "text": current_chunk.strip(),
                "wordCount": len(current_chunk.split())
            })
            chunk_index += 1
            words = current_chunk.split()
            overlap_words = " ".join(words[-15:]) if len(words) > 15 else ""
            current_chunk = (overlap_words + " " + p).strip()
        else:
            current_chunk = (current_chunk + "\n\n" + p).strip()

    if current_chunk.strip():
        chunks.append({
            "id": f"chunk-{chunk_index}",
            "page": current_page,
            "text": current_chunk.strip(),
            "wordCount": len(current_chunk.split())
        })

    return chunks

def _has_chartable_data(text: str, ext: str = "") -> bool:
    """
    Detects whether extracted document text contains genuine numerical/tabular metrics
    suitable for chart generation (ignoring standalone dates, years, and phone numbers).
    """
    if not text or not text.strip():
        return False

    # Strip phone numbers, years, and dates so resumes/letters don't false-trigger chart mode
    cleaned = re.sub(r"\+?\d[\d\s\-().]{7,}\d", " ", text)
    cleaned = re.sub(r"\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b", " ", cleaned)
    cleaned = re.sub(r"\b(?:19|20)\d{2}\b", " ", cleaned)

    if ext in ("csv", "tsv", "xlsx", "xls"):
        nums = re.findall(r"(?<![a-zA-Z])\d+(?:[.,]\d+)?%?", cleaned)
        return len(nums) >= 3

    metric_tokens = re.findall(
        r"(?i)(?:\$\s*\d[\d,]*(?:\.\d+)?|\b\d+(?:\.\d+)?%|\b\d[\d,]*(?:\.\d+)?\s*(?:ms|rps|sec|mb|gb|tb|users|requests|revenue|mrr|arr|cost|growth|rate|ratio|score|units|sales|profit|orders)\b)",
        cleaned,
    )
    if len(metric_tokens) >= 3:
        return True

    # Tabular numeric rows (e.g., markdown/PDF tables with >= 2 numeric figures per line across >= 2 lines)
    tabular_rows = 0
    for line in cleaned.splitlines():
        if "|" in line or "," in line or "\t" in line:
            line_nums = re.findall(r"\b\d+(?:[.,]\d+)?%?\b", line)
            if len(line_nums) >= 2:
                tabular_rows += 1
    return tabular_rows >= 2


def generate_suggested_questions(text: str, filename: str) -> List[str]:
    """Dynamically generates 4 highly relevant questions based on document content."""
    text_lower = text.lower()
    questions = []

    if "api" in text_lower or "endpoint" in text_lower or "swagger" in text_lower:
        questions.append("What are the primary API endpoints, request schemas, and authentication methods?")
    if "security" in text_lower or "auth" in text_lower or "compliance" in text_lower:
        questions.append("What security, compliance, or access control policies are defined?")
    if "price" in text_lower or "cost" in text_lower or "revenue" in text_lower or "mrr" in text_lower or "budget" in text_lower:
        questions.append("What are the key financial numbers, pricing structures, or budget metrics?")
    if "architecture" in text_lower or "database" in text_lower or "kubernetes" in text_lower or "cloud" in text_lower:
        questions.append("Summarize the system architecture, infrastructure components, and deployment model.")
    if "error" in text_lower or "issue" in text_lower or "bug" in text_lower:
        questions.append("What known issues, errors, or troubleshooting guidelines are mentioned?")
    if "requirement" in text_lower or "step" in text_lower or "workflow" in text_lower:
        questions.append("Extract all key requirements and step-by-step action items.")
    if "experience" in text_lower and ("skills" in text_lower or "education" in text_lower or "certifications" in text_lower):
        questions.append("Summarize the candidate's professional summary, core technical skills, experience, and certifications.")

    # Fallbacks if text didn't trigger enough domain keywords
    fallbacks = [
        f"Summarize the entire document and highlight the main points of {filename}.",
        "Describe all key sections, details, and findings covered in this document.",
        "Extract the most important facts, milestones, or action items from the text.",
        "Generate a structured overview of the uploaded document."
    ]

    for fb in fallbacks:
        if len(questions) < 4 and fb not in questions:
            questions.append(fb)

    return questions[:4]

def rank_relevant_chunks(query: str, chunks: List[Dict[str, Any]], top_k: int = 4) -> List[Dict[str, Any]]:
    """Ranks chunks by keyword match and relevance to query."""
    query_words = set(re.findall(r'\b[a-zA-Z0-9_-]{3,}\b', query.lower()))
    scored_chunks = []

    for chunk in chunks:
        chunk_text_lower = chunk["text"].lower()
        score = 0
        matched_terms = []
        for word in query_words:
            count = chunk_text_lower.count(word)
            if count > 0:
                score += (count * 2)
                matched_terms.append(word)

        # Proximity bonus if multiple words appear together
        query_snippet = " ".join(list(query_words)[:3])
        if query_snippet and query_snippet in chunk_text_lower:
            score += 15

        scored_chunks.append({
            **chunk,
            "score": score,
            "matchedTerms": matched_terms
        })

    scored_chunks.sort(key=lambda x: x["score"], reverse=True)
    # If no keywords matched, return the first few chunks
    top_chunks = scored_chunks[:top_k]
    if all(c["score"] == 0 for c in top_chunks) and len(chunks) > 0:
        return chunks[:top_k]
    return top_chunks

@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    storageMode: str = Form("both"),
    authorization: Optional[str] = Header(None),
):
    """
    Parses and indexes an uploaded document (PDF, DOCX, CSV, TXT, Markdown, JSON, Code).
    Extracts text, calculates pages/metrics, builds semantic chunks, and generates suggested questions.
    """
    raw_name = (file.filename or "uploaded_document.txt").replace("\\", "/")
    filename = pathlib.Path(raw_name).name.strip() or "uploaded_document.txt"
    file_bytes = await file.read()
    file_size_bytes = len(file_bytes)

    if file_size_bytes == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    extracted_text = ""
    pages_count = 1
    ext = filename.lower().split(".")[-1] if "." in filename else ""

    try:
        # 1. PDF Parser
        if ext == "pdf":
            try:
                import pypdf
                reader = pypdf.PdfReader(io.BytesIO(file_bytes))
                pages_count = max(1, len(reader.pages))
                page_texts = []
                for idx, page in enumerate(reader.pages, 1):
                    t = page.extract_text() or ""
                    if t.strip():
                        page_texts.append(f"[Page {idx}]\n{t.strip()}")
                extracted_text = "\n\n".join(page_texts)
            except Exception as pdf_err:
                # Fallback to pdfplumber
                try:
                    pdfplumber = importlib.import_module("pdfplumber")
                    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
                        pages_count = max(1, len(pdf.pages))
                        page_texts = [f"[Page {i+1}]\n{p.extract_text() or ''}" for i, p in enumerate(pdf.pages)]
                        extracted_text = "\n\n".join([pt for pt in page_texts if pt.strip()])
                except Exception:
                    raise HTTPException(status_code=400, detail=f"Failed to read PDF: {str(pdf_err)}")

        # 2. DOCX Parser
        elif ext in ["docx", "doc"]:
            try:
                import docx
                doc = docx.Document(io.BytesIO(file_bytes))
                paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
                tables_text = []
                for table in doc.tables:
                    for row in table.rows:
                        row_vals = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                        if row_vals:
                            tables_text.append(" | ".join(row_vals))
                extracted_text = "\n\n".join(paragraphs + tables_text)
                pages_count = max(1, math.ceil(len(extracted_text.split()) / 450))
            except Exception as docx_err:
                raise HTTPException(status_code=400, detail=f"Failed to parse Word document: {str(docx_err)}")

        # 3. CSV / Spreadsheet Parser (supports large sheets up to 50,000 rows)
        elif ext in ["csv", "tsv"]:
            try:
                text_content = file_bytes.decode("utf-8", errors="replace")
                lines = [line.strip() for line in text_content.splitlines() if line.strip()]
                pages_count = max(1, math.ceil(len(lines) / 60))
                max_rows = 50000
                extracted_text = "\n".join(lines[:max_rows])
                if len(lines) > max_rows:
                    extracted_text += f"\n\n[... truncated {len(lines) - max_rows} additional rows]"
            except Exception as csv_err:
                raise HTTPException(status_code=400, detail=f"Failed to read CSV: {str(csv_err)}")

        # 4. Plain Text, Markdown, JSON, Code
        else:
            try:
                extracted_text = file_bytes.decode("utf-8")
            except UnicodeDecodeError:
                extracted_text = file_bytes.decode("latin-1", errors="replace")
            pages_count = max(1, math.ceil(len(extracted_text.split()) / 500))

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error extracting document text: {str(e)}")

    if not extracted_text.strip():
        extracted_text = f"File {filename} was indexed, but no readable text layer was found."

    # Format human-readable size
    if file_size_bytes < 1024:
        size_str = f"{file_size_bytes} B"
    elif file_size_bytes < 1024 * 1024:
        size_str = f"{(file_size_bytes / 1024):.1f} KB"
    else:
        size_str = f"{(file_size_bytes / (1024 * 1024)):.2f} MB"

    chunks = extract_chunks(extracted_text)
    word_count = len(extracted_text.split())

    # Build concise document summary
    lines = [line for line in extracted_text.split("\n") if len(line.strip()) > 30]
    if len(lines) >= 3:
        summary_preview = " ".join(lines[:3])[:240] + "..."
    else:
        summary_preview = extracted_text[:240].strip() + "..."

    has_chart_data = _has_chartable_data(extracted_text, ext)
    doc_id = f"doc_{int(time.time())}_{abs(hash(filename)) % 10000}"

    uid = await _doc_user_id(authorization)
    kb_enabled = await is_kb_plugin_enabled(uid)
    raw_mode = (storageMode or "both").strip().lower()
    if raw_mode not in ("vector", "knowledge_base", "both"):
        raw_mode = "both"
    effective_mode = raw_mode if kb_enabled else "vector"

    vdb_cfg = await get_active_plugin_config(uid, "plug_vectordb")
    doc_meta = {
        "id": doc_id,
        "name": filename,
        "size": size_str,
        "pages": pages_count,
        "words": word_count,
        "chunksCount": len(chunks),
        "hasChartData": has_chart_data,
        "storageMode": effective_mode,
        "summary": summary_preview,
        "previewSnippet": extracted_text[:800],
        "timestamp": int(time.time()),
    }

    vector_store_label = "Knowledge Base Graph"
    embed_model = "Graph Entity Index"
    if effective_mode in ("vector", "both"):
        vector_store_label, embed_model = await _persist_chunks_to_active_store(
            uid=uid,
            vdb_cfg=vdb_cfg,
            doc_name=filename,
            chunks=chunks,
            extra_meta=doc_meta,
        )

    kb_stats: Dict[str, Any] = {}
    if effective_mode in ("knowledge_base", "both"):
        kb_rec = index_document_knowledge_graph(
            user_id=uid,
            doc_name=filename,
            chunks=chunks,
            storage_mode=effective_mode,
            summary=summary_preview,
            pages=pages_count,
            size=size_str,
        )
        kb_stats = {
            "entityCount": sum(1 for n in (kb_rec.get("nodes") or []) if n.get("type") == "entity"),
            "qaCount": len(kb_rec.get("qaMemory") or []),
        }

    status_label = (
        "Graph KB Only"
        if effective_mode == "knowledge_base"
        else (f"Hybrid ({vector_store_label} + KB)" if effective_mode == "both" else f"Indexed ({vector_store_label})")
    )

    return {
        "success": True,
        "document": {
            **doc_meta,
            **kb_stats,
            "status": status_label,
            "vectorStore": vector_store_label,
            "embeddingModel": embed_model,
        },
    }


@router.post("/sync-wiki")
async def sync_workspace_wiki(
    req: WikiSyncRequest,
    authorization: Optional[str] = Header(None),
):
    """
    Syncs live Notion or Confluence workspace pages via the configured plug_notion credentials
    and writes vectors directly into the user's active Vector DB (pgvector/Qdrant/Pinecone or Local FAISS).
    """
    uid = await _doc_user_id(authorization)
    notion_cfg = await get_active_plugin_config(uid, "plug_notion")
    if not notion_cfg or not notion_cfg.get("apiKey"):
        raise HTTPException(
            status_code=400,
            detail="Notion / Confluence Sync plugin is not connected. Configure your Integration Token in Plugin Marketplace first.",
        )

    provider = (req.provider or notion_cfg.get("provider") or "notion").lower()
    api_key = notion_cfg["apiKey"]

    try:
        if provider == "confluence":
            pages = await fetch_confluence_pages(
                base_url=notion_cfg.get("endpointUrl", ""),
                api_token=api_key,
                email=notion_cfg.get("extra", ""),
                space_key=req.spaceKey or notion_cfg.get("collectionOrProject", ""),
                max_pages=req.maxPages,
            )
        else:
            pages = await fetch_notion_pages(api_key=api_key, query=req.query, max_pages=req.maxPages)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to sync from {provider}: {exc}")

    vdb_cfg = await get_active_plugin_config(uid, "plug_vectordb")
    synced_docs = []
    for p in pages:
        title = p.get("title") or "Workspace Page"
        doc_name = f"[{provider.capitalize()}] {title}"
        text = p.get("content", "")
        chunks = extract_chunks(text)
        word_count = len(text.split())
        doc_id = f"wiki_{p.get('id', int(time.time()))}"
        has_chart = _has_chartable_data(text)
        doc_meta = {
            "id": doc_id,
            "name": doc_name,
            "size": f"{max(1, round(len(text) / 1024, 1))} KB",
            "pages": 1,
            "words": word_count,
            "chunksCount": len(chunks),
            "hasChartData": has_chart,
            "sourceUrl": p.get("url", ""),
            "summary": text[:240].strip() + "...",
            "previewSnippet": text[:800],
            "timestamp": int(time.time()),
        }
        vector_store_label, embed_model = await _persist_chunks_to_active_store(
            uid=uid,
            vdb_cfg=vdb_cfg,
            doc_name=doc_name,
            chunks=chunks,
            source_url=p.get("url", ""),
            extra_meta=doc_meta,
        )
        synced_docs.append(
            {
                **doc_meta,
                "status": f"Synced ({vector_store_label})",
                "vectorStore": vector_store_label,
                "embeddingModel": embed_model,
            }
        )

    return {"success": True, "provider": provider, "documents": synced_docs}


def _build_context_and_citations(
    chunks: List[Dict[str, Any]],
    sensitivity_mode: str,
) -> tuple[str, List[str], List[Dict[str, Any]]]:
    raw_context_blocks: List[str] = []
    citations: List[str] = []
    source_excerpts: List[Dict[str, Any]] = []

    for idx_c, c in enumerate(chunks, 1):
        txt = c.get("text", "")
        if sensitivity_mode == "redacted_summary":
            txt = redact_sensitive_text(txt)
        rerank_sc = round(float(c.get("rerankScore", c.get("denseScore", 0.0))), 3)
        raw_context_blocks.append(
            f"[Chunk {idx_c} | Page {c.get('page', 1)} | Rerank {rerank_sc} | Sim {c.get('denseScore', 0.0)}]:\n{txt}"
        )

        p_num = int(c.get("page", 1))
        c_ref = f"Page {p_num}"
        if c_ref not in citations:
            citations.append(c_ref)
        lines = [line.strip() for line in c.get("text", "").split("\n") if len(line.strip()) > 15 and not line.startswith("[Page")]
        snippet = " ".join(lines[:2])[:200]
        if sensitivity_mode in ("redacted_summary", "high_level_only") and snippet:
            snippet = redact_sensitive_text(snippet)
        if snippet:
            source_excerpts.append({"page": p_num, "excerpt": snippet, "rerankScore": rerank_sc})

    return "\n\n---\n\n".join(raw_context_blocks), citations, source_excerpts


def _strip_inline_page_citations(text: str) -> str:
    """
    Removes redundant inline page citations like [Page 1, 2] or (Page 3) from
    generated answers since page pills and quotes render separately in Ground Truth.
    """
    if not text:
        return text
    cleaned = re.sub(
        r"\s*[\[(]\s*Pages?\s*\d+(?:\s*(?:,|;|&|and|-|–)\s*(?:Pages?\s*)?\d+)*\s*[\])]",
        "",
        text,
        flags=re.I,
    )
    cleaned = re.sub(r"[ \t]+([.,;:!?])", r"\1", cleaned)
    cleaned = re.sub(r"[ \t]+\|", " |", cleaned)
    return "\n".join(line.rstrip() for line in cleaned.splitlines()).strip()


def _build_rag_prompt(
    effective_query: str,
    context_text: str,
    policy_directive: str,
    is_chart_mode: bool,
    query_intent: str = "factual",
    corrective_note: str = "",
) -> str:
    if is_chart_mode:
        return (
            f"You are a precise AI document analyst. Extract numerical comparisons STRICTLY from the provided document excerpts.\n"
            f"{policy_directive}{corrective_note}"
            f"Format your answer into TWO parts:\n"
            f"PART 1: An interactive ```json_chart``` JSON block ('type', 'title', 'data').\n"
            f"PART 2: Detailed analytical breakdown explaining insights clearly without inserting inline page numbers (page citations appear separately in Ground Truth).\n\n"
            f"DOCUMENT EXCERPTS:\n{context_text}\n\n"
            f"QUESTION: {effective_query}\n\nANSWER:"
        )
    if query_intent == "analytical":
        return (
            f"You are an expert AI analyst. Keep every underlying fact, metric, name, and skill STRICTLY faithful to the retrieved document excerpts below (never invent unmentioned experience or figures), while providing clear critical analysis to answer the user's evaluative/rating request.\n"
            f"{policy_directive}{corrective_note}"
            f"PRESENTATION RULES (clean, interactive, user-friendly):\n"
            f"1. Start with `### Quick Verdict` summarizing your evaluation in 1-2 plain-language sentences and giving an explicit numeric rating (e.g. `Overall Rating: **X.X / 5**`) when requested.\n"
            f"2. Provide a structured Markdown rubric table (`Category | Rating | Documented Evidence`) summarizing grounded evidence cleanly.\n"
            f"3. Conclude with concise `### Key Strengths` and `### Gaps / Suggestions` bullet points.\n"
            f"4. Never refuse to analyze or rate simply because the document itself has no pre-written score — synthesize the rating transparently from the evidence below.\n"
            f"5. Do NOT include inline page numbers (such as `[Page 1]`, `[Page 1, 2]`, or `(Page 2)`) anywhere in the answer text — page numbers and quotes are already shown separately in Ground Truth below.\n"
            f"6. Do NOT output raw HTML tags such as `<br>`; keep each Markdown table cell concise on one line using short semicolon-separated phrases.\n\n"
            f"DOCUMENT EXCERPTS:\n{context_text}\n\n"
            f"QUESTION: {effective_query}\n\nANSWER:"
        )
    return (
        f"You are a clear, precise AI document analyst. Keep every fact, figure, name, and claim STRICTLY faithful to the retrieved reranked document excerpts without changing meaning or guessing unmentioned details.\n"
        f"{policy_directive}{corrective_note}"
        f"PRESENTATION RULES (clean, clear, user-friendly):\n"
        f"1. Start with `### Quick Answer` giving the direct answer in 1-2 plain-language sentences.\n"
        f"2. Follow with clear bullet points or a concise table organizing the supporting details.\n"
        f"3. Do NOT include inline page numbers (such as `[Page 1]`, `[Page 1, 2]`, or `(Page 2)`) unless the user explicitly asks which page something appears on — page numbers and quotes are already displayed in Ground Truth below.\n"
        f"4. Do NOT output raw HTML tags such as `<br>`; keep any table cell concise on a single line.\n"
        f"5. If the excerpts lack an answer to a specific factual claim, state clearly what is missing without guessing.\n\n"
        f"DOCUMENT EXCERPTS:\n{context_text}\n\n"
        f"QUESTION: {effective_query}\n\nANSWER:"
    )


@router.post("/query")
async def query_document(
    req: QueryRequest,
    authorization: Optional[str] = Header(None),
):
    """
    Production RAG Pipeline (Zero-RAM Storage, Per-User Isolated):
      1. Guardrail input check
      2. Load chunks & search from user's Vector DB (pgvector/Qdrant/Pinecone or Local Disk FAISS)
      3. Hybrid Dense + BM25 Reciprocal Rank Fusion retrieval (top_k=8)
      4. Middle-layer HITL Clarification for Very Sensitive data or Unfinished queries
      5. Grounded Answer Generation via LLM Load Balancer + Faithfulness Validation
    """
    start_time = time.time()
    filename = req.documentName

    guard_res = guardrail_engine.inspect_input(req.query, profile="chat")
    if not guard_res.allowed:
        raise HTTPException(status_code=400, detail=guard_res.blocked_reason)
    clean_query = guard_res.sanitized_text

    uid = await _doc_user_id(authorization)
    kb_enabled = await is_kb_plugin_enabled(uid)
    kb_meta = get_document_kb_meta(uid, filename)
    doc_storage_mode = (kb_meta or {}).get("storageMode") or "vector"

    # Parse HITL choice overrides (if user responded to clarification / sensitivity prompt)
    hitl_choice = (req.hitlChoice or "").strip()
    focus_page: Optional[int] = None
    if hitl_choice.startswith("focus_page_"):
        try:
            focus_page = int(hitl_choice.replace("focus_page_", ""))
        except ValueError:
            focus_page = None

    effective_query = clean_query
    if req.hitlCustomText and req.hitlCustomText.strip():
        effective_query = f"{clean_query} ({req.hitlCustomText.strip()})"
    elif hitl_choice == "summarize_overview":
        effective_query = f"summarize entire document {clean_query}"

    sensitivity_mode = hitl_choice if hitl_choice in ("redacted_summary", "high_level_only", "full_verified") else ""

    # Step 0: Check isolated per-document Knowledge Base for exact / near-identical saved Q&A (0 tokens)
    if (
        kb_enabled
        and kb_meta is not None
        and doc_storage_mode in ("knowledge_base", "both")
        and not req.forceFresh
        and focus_page is None
    ):
        kb_hit = await match_document_qa_memory(
            user_id=uid,
            doc_name=filename,
            query=effective_query,
            sensitivity_mode=sensitivity_mode,
            hitl_choice=hitl_choice,
        )
        if kb_hit:
            saved_item = kb_hit["matched"]
            saved_val = saved_item.get("validation") or {}
            kb_answer = str(saved_item.get("answer", ""))
            if sensitivity_mode in ("redacted_summary", "high_level_only"):
                kb_answer = redact_sensitive_text(kb_answer)
            kb_answer, _ = guardrail_engine.sanitize_output(kb_answer, profile="chat")
            latency_ms = max(1, int((time.time() - start_time) * 1000))
            return {
                "success": True,
                "needsClarification": False,
                "documentName": filename,
                "query": req.query,
                "answer": kb_answer,
                "validation": {
                    "isGrounded": bool(saved_val.get("isGrounded", True)),
                    "groundingScore": int(saved_val.get("groundingScore", 95)),
                    "numericGroundingPercent": int(saved_val.get("numericGroundingPercent", 100)),
                    "status": saved_val.get("status", "Verified in Document Knowledge Base"),
                    "vectorStoreUsed": "Document Knowledge Base (0 Tokens)",
                    "embeddingModel": "KB Exact/Semantic Memory",
                    "rerankerUsed": f"Document KB ({kb_hit['matchType']})",
                    "queryIntent": saved_item.get("queryIntent", "factual"),
                    "candidatesScanned": int(kb_meta.get("qaCount") or 1),
                    "correctiveRetryApplied": False,
                    "topSimilarity": float(kb_hit["similarity"]),
                    "hitlApplied": hitl_choice or None,
                    "sourceUrl": kb_meta.get("sourceUrl") or "",
                    "verdict": (
                        f"Served directly from isolated \"{filename}\" Knowledge Base "
                        f"({int(round(kb_hit['similarity'] * 100))}% match • 0 LLM tokens)."
                    ),
                    "citations": saved_val.get("citations") or [],
                    "sourceExcerpts": saved_val.get("sourceExcerpts") or [],
                    "chunksAnalyzed": int(saved_val.get("chunksAnalyzed") or 1),
                    "latencyMs": latency_ms,
                    "servedFromKb": True,
                    "kbMatchScore": kb_hit["similarity"],
                    "kbMatchType": kb_hit["matchType"],
                    "matchedQuestion": saved_item.get("question", ""),
                    "storageMode": doc_storage_mode,
                },
            }

    vdb_cfg = await get_active_plugin_config(uid, "plug_vectordb")
    cloud_active = is_external_vectordb_active(vdb_cfg)

    if kb_enabled and kb_meta is not None and doc_storage_mode == "knowledge_base":
        retrieval = retrieve_from_document_graph(
            user_id=uid,
            doc_name=filename,
            query=effective_query,
            top_k=8,
            focus_page=focus_page,
        )
        if not retrieval["chunks"] and not req.documentContent:
            raise HTTPException(
                status_code=400,
                detail=f"Document '{filename}' Knowledge Base has no indexed facts yet. Re-upload it first.",
            )
    else:
        chunks = req.chunks or []
        if not chunks:
            if cloud_active and vdb_cfg is not None:
                chunks = await fetch_vectordb_document_chunks(vdb_cfg, filename, user_id=uid)
            if not chunks:
                chunks = load_persisted_faiss_chunks(filename, user_id=uid)

        if not chunks and req.documentContent:
            chunks = extract_chunks(req.documentContent)
            if chunks:
                await _persist_chunks_to_active_store(
                    uid=uid,
                    vdb_cfg=vdb_cfg,
                    doc_name=filename,
                    chunks=chunks,
                )

        if not chunks:
            raise HTTPException(
                status_code=400,
                detail=f"Document '{filename}' has no indexed vectors for this account. Please upload it first."
            )

        retrieval = await hybrid_retrieve_chunks(
            query=effective_query,
            doc_name=filename,
            chunks=chunks,
            vdb_cfg=vdb_cfg,
            top_k=6,
            focus_page=focus_page,
            user_id=uid,
        )
        if kb_enabled and kb_meta is not None and doc_storage_mode == "both":
            boost_chunks = get_graph_boost_chunks(
                user_id=uid,
                doc_name=filename,
                query=effective_query,
                existing_chunks=retrieval["chunks"],
                top_k=3,
            )
            if boost_chunks:
                merged_pool = list(retrieval.get("allCandidates") or retrieval["chunks"]) + boost_chunks
                reranked_boost, _ = await rerank_chunks(
                    query=effective_query,
                    candidates=merged_pool,
                    top_k=max(6, len(retrieval["chunks"])),
                    user_id=uid,
                    enable_llm_rerank=False,
                )
                retrieval["chunks"] = reranked_boost
                retrieval["allCandidates"] = merged_pool
                retrieval["rerankerUsed"] = f"{retrieval.get('rerankerUsed', 'Cross-Attention')} + Graph Boost"

    relevant_chunks = retrieval["chunks"]
    all_candidates = retrieval.get("allCandidates") or relevant_chunks
    candidates_scanned = int(retrieval.get("candidatesScanned") or len(relevant_chunks))
    reranker_used = str(retrieval.get("rerankerUsed") or "Cross-Attention Lexical + Entity")
    query_intent = str(retrieval.get("queryIntent") or "factual")
    vector_store_used = retrieval["vectorStoreUsed"]
    embedding_model = retrieval["embeddingModel"]
    top_similarity = float(retrieval["topSimilarity"])

    # Middle-layer Human-in-the-Loop (HITL) gate for Sensitive or Confused/Ambiguous queries
    if not hitl_choice:
        hitl_prompt = detect_hitl_clarification(effective_query, relevant_chunks, top_similarity)
        if hitl_prompt is not None:
            latency_ms = int((time.time() - start_time) * 1000)
            return {
                "success": True,
                "needsClarification": True,
                "hitl": hitl_prompt,
                "documentName": filename,
                "query": req.query,
                "validation": {
                    "vectorStoreUsed": vector_store_used,
                    "embeddingModel": embedding_model,
                    "rerankerUsed": reranker_used,
                    "candidatesScanned": candidates_scanned,
                    "topSimilarity": top_similarity,
                    "chunksAnalyzed": len(relevant_chunks),
                    "latencyMs": latency_ms,
                },
            }

    # Sensitivity policy enforcement
    sensitivity_mode = hitl_choice if hitl_choice in ("redacted_summary", "high_level_only", "full_verified") else ""
    context_text, citations, source_excerpts = _build_context_and_citations(relevant_chunks, sensitivity_mode)

    query_trimmed = effective_query.strip()
    query_lower = query_trimmed.lower()
    is_chart_mode = (
        query_trimmed.startswith("/chart")
        or query_trimmed.startswith("\\chart")
        or "/chart" in query_lower
        or "\\chart" in query_lower
    )

    policy_directive = ""
    if sensitivity_mode == "redacted_summary":
        policy_directive = "SECURITY POLICY: Mask any personal emails, credentials, SSNs, or private dollar figures as [REDACTED]. Focus on safe explanation.\n"
    elif sensitivity_mode == "high_level_only":
        policy_directive = "SECURITY POLICY: Provide high-level themes and policy takeaways ONLY. Do NOT quote raw personal identifiers, tokens, or private numbers.\n"

    prompt = _build_rag_prompt(effective_query, context_text, policy_directive, is_chart_mode, query_intent=query_intent)
    gemini_candidates = [req.modelId or "gemini-2.5-flash", "gemini-2.5-flash", "gemini-flash-latest", "gemini-2.0-flash"]
    raw_llm_answer = await llm_load_balancer.generate_json_with_failover(
        gemini_api_key=settings.GEMINI_API_KEY,
        preferred_models=gemini_candidates,
        prompt=prompt,
        ollama_model="auraai",
        timeout_sec=45.0,
        as_json=False,
    ) or ""
    answer = raw_llm_answer
    corrective_retry_applied = False

    if raw_llm_answer.strip():
        initial_val = validate_rag_answer(raw_llm_answer, relevant_chunks, top_similarity, query_intent=query_intent)
        needs_retry = (
            initial_val["groundingScore"] < 55
            or initial_val.get("numericGroundingPercent", 100) < 70
        )
        if needs_retry and len(all_candidates) > len(relevant_chunks):
            expanded_chunks = all_candidates[:10]
            exp_context, exp_citations, exp_excerpts = _build_context_and_citations(expanded_chunks, sensitivity_mode)
            retry_prompt = _build_rag_prompt(
                effective_query,
                exp_context,
                policy_directive,
                is_chart_mode,
                query_intent=query_intent,
                corrective_note=(
                    "STRICT GROUNDING CORRECTION: Verify every figure, date, and claim against the expanded reranked chunks below. "
                    "Omit unsupported numbers.\n"
                ),
            )
            retry_answer = await llm_load_balancer.generate_json_with_failover(
                gemini_api_key=settings.GEMINI_API_KEY,
                preferred_models=gemini_candidates,
                prompt=retry_prompt,
                ollama_model="auraai",
                timeout_sec=45.0,
                as_json=False,
            ) or ""
            if retry_answer.strip():
                corrective_retry_applied = True
                retry_val = validate_rag_answer(retry_answer, expanded_chunks, top_similarity, query_intent=query_intent)
                if retry_val["groundingScore"] >= initial_val["groundingScore"]:
                    answer = retry_answer
                    relevant_chunks = expanded_chunks
                    citations = exp_citations
                    source_excerpts = exp_excerpts

    if not answer.strip():
        extracted_points = []
        for c in relevant_chunks:
            p_text = c.get("text", "")
            lines = [line.strip() for line in p_text.split("\n") if len(line.strip()) > 25]
            for line in lines[:2]:
                clean_line = redact_sensitive_text(line) if sensitivity_mode in ("redacted_summary", "high_level_only") else line
                if clean_line not in extracted_points:
                    extracted_points.append(f"- {clean_line}")
        bullets = "\n".join(extracted_points[:6])
        answer = (
            f"### Document Summary\n"
            f"Key grounded findings from **{filename}**:\n\n"
            f"{bullets}"
        )

    if not re.search(r"\bpages?\b", query_lower):
        answer = _strip_inline_page_citations(answer)
    if sensitivity_mode in ("redacted_summary", "high_level_only"):
        answer = redact_sensitive_text(answer)
    answer, _ = guardrail_engine.sanitize_output(answer, profile="chat")

    val_metrics = validate_rag_answer(answer, relevant_chunks, top_similarity, query_intent=query_intent)
    latency_ms = int((time.time() - start_time) * 1000)
    source_url = next((str(c.get("sourceUrl") or "") for c in relevant_chunks if c.get("sourceUrl")), "")

    return {
        "success": True,
        "needsClarification": False,
        "documentName": filename,
        "query": req.query,
        "answer": answer,
        "validation": {
            "isGrounded": val_metrics["groundingScore"] >= 45,
            "groundingScore": val_metrics["groundingScore"],
            "numericGroundingPercent": val_metrics.get("numericGroundingPercent", 100),
            "status": val_metrics["status"],
            "vectorStoreUsed": vector_store_used,
            "embeddingModel": embedding_model,
            "rerankerUsed": reranker_used,
            "queryIntent": query_intent,
            "candidatesScanned": candidates_scanned,
            "correctiveRetryApplied": corrective_retry_applied,
            "topSimilarity": top_similarity,
            "hitlApplied": hitl_choice or None,
            "sourceUrl": source_url,
            "verdict": f"{val_metrics['status']} ({val_metrics['groundingScore']}% verified across {len(relevant_chunks)} reranked chunks).",
            "citations": citations,
            "sourceExcerpts": source_excerpts[:4],
            "chunksAnalyzed": len(relevant_chunks),
            "latencyMs": latency_ms,
            "servedFromKb": False,
            "storageMode": doc_storage_mode,
        },
    }


@router.delete("/{document_name:path}")
async def delete_indexed_document(
    document_name: str,
    authorization: Optional[str] = Header(None),
):
    """
    Deletes a document's vectors and index entries from the user's active Vector DB
    (pgvector / Qdrant / Pinecone) and per-user Local FAISS disk store.
    """
    uid = await _doc_user_id(authorization)
    vdb_cfg = await get_active_plugin_config(uid, "plug_vectordb")
    deleted_external = False
    if is_external_vectordb_active(vdb_cfg) and vdb_cfg is not None:
        deleted_external = await delete_vectordb_document(vdb_cfg, document_name, user_id=uid)
    deleted_faiss = delete_faiss_document(document_name, user_id=uid)
    deleted_kb = delete_document_kb(uid, document_name)

    return {
        "success": True,
        "documentName": document_name,
        "deletedFromVectorDb": deleted_external,
        "deletedFromFaiss": deleted_faiss,
        "deletedFromKnowledgeBase": deleted_kb,
    }
