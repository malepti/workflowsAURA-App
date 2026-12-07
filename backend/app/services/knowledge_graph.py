import hashlib
import json
import math
import pathlib
import re
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

from app.core.guardrails import guardrail_engine
from app.core.plugin_store import get_plugin_raw_record
from app.services.vector_rag import (
    _is_analytical_eval_query,
    _is_broad_summary_query,
    _safe_doc_slug,
    _safe_user_slug,
    _tokenize_terms,
    generate_embeddings_batch,
    redact_sensitive_text,
)

KB_STORE_DIR = pathlib.Path(__file__).resolve().parent.parent.parent / "data" / "knowledge_graphs"
KB_STORE_DIR.mkdir(parents=True, exist_ok=True)
KB_STORE_ROOT = KB_STORE_DIR.resolve()
MAX_QA_PER_KB = 500
MAX_CHUNKS_PER_DOC_KB = 500


def _assert_inside_kb_dir(path: pathlib.Path) -> pathlib.Path:
    resolved = path.resolve()
    if not resolved.is_relative_to(KB_STORE_ROOT):
        raise ValueError("Invalid Knowledge Base storage path.")
    return path

_ENTITY_STOPWORDS = {
    "the", "and", "for", "with", "this", "that", "from", "into", "using", "used",
    "based", "across", "about", "what", "which", "when", "where", "how", "why",
    "there", "their", "have", "has", "had", "been", "being", "will", "would",
    "could", "should", "also", "more", "most", "other", "some", "such", "than",
    "only", "very", "page", "chunk", "document", "answer", "question", "quick",
    "verdict", "summary", "overview", "details", "system", "platform", "data",
    "project", "projects", "skills", "experience", "key", "strengths", "gaps",
    "suggestions", "category", "rating", "evidence", "documented", "overall",
}


def _user_kb_dir(user_id: Optional[str]) -> pathlib.Path:
    udir = _assert_inside_kb_dir(KB_STORE_DIR / _safe_user_slug(user_id))
    (udir / "docs").mkdir(parents=True, exist_ok=True)
    return udir


def _chat_kb_path(user_id: Optional[str]) -> pathlib.Path:
    return _assert_inside_kb_dir(_user_kb_dir(user_id) / "chat_kb.json")


def _doc_kb_path(user_id: Optional[str], doc_name: str) -> pathlib.Path:
    clean_doc = pathlib.Path(doc_name or "document").name or "document"
    return _assert_inside_kb_dir(_user_kb_dir(user_id) / "docs" / f"{_safe_doc_slug(clean_doc)}.json")


def _read_json(path: pathlib.Path, default: Dict[str, Any]) -> Dict[str, Any]:
    if path.exists():
        try:
            loaded = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                return loaded
        except Exception:
            pass
    return dict(default)


def _write_json(path: pathlib.Path, payload: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


async def is_kb_plugin_enabled(user_id: Optional[str]) -> bool:
    uid = (user_id or "guest_user_default").strip() or "guest_user_default"
    rec = await get_plugin_raw_record(uid, "plug_knowledge_graph")
    return bool(rec and rec.get("isEnabled", False))


def _normalize_question(query: str) -> str:
    cleaned = re.sub(r"[^\w\s]", " ", (query or "").lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def _entity_id(label: str) -> str:
    digest = hashlib.sha256(label.lower().encode("utf-8")).hexdigest()[:10]
    slug = re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_")[:24] or "term"
    return f"ent_{slug}_{digest}"


def extract_entities_deterministic(text: str, max_items: int = 12) -> List[str]:
    """Extracts crisp domain/technical entities & metrics without LLM calls."""
    if not text:
        return []
    counts: Dict[str, int] = {}
    canonical: Dict[str, str] = {}

    def _add(term: str, weight: int = 1) -> None:
        clean = term.strip(" .,;:!?()[]{}\"'`")
        if len(clean) < 2 or len(clean) > 48:
            return
        low = clean.lower()
        if low in _ENTITY_STOPWORDS or clean.isdigit():
            return
        if low not in canonical:
            canonical[low] = clean
        counts[low] = counts.get(low, 0) + weight

    # Uppercase acronyms (AWS, RAG, MCP, LLM, JWT, SQL, API, etc.)
    for match in re.findall(r"\b[A-Z][A-Z0-9/+_-]{1,12}\b", text):
        _add(match, weight=3)

    # CamelCase / technical product names & multi-word phrases
    for match in re.findall(r"\b[A-Z][a-zA-Z0-9.+#/-]{2,}(?:\s+[A-Z][a-zA-Z0-9.+#/-]{1,}){0,2}\b", text):
        _add(match, weight=2)

    # Metrics / percentages / currency figures
    for match in re.findall(r"(?:\$\s?\d[\d,]*(?:\.\d+)?|\b\d+(?:\.\d+)?%)", text):
        _add(match, weight=2)

    # Strong domain lowercase tokens if still sparse
    for tok in _tokenize_terms(text):
        if len(tok) >= 4 and tok not in _ENTITY_STOPWORDS:
            _add(tok, weight=1)

    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    return [canonical[k] for k, _ in ranked[:max_items]]


def _cosine_sim(v1: List[float], v2: List[float]) -> float:
    if not v1 or not v2 or len(v1) != len(v2):
        return 0.0
    dot = sum(a * b for a, b in zip(v1, v2))
    n1 = math.sqrt(sum(a * a for a in v1))
    n2 = math.sqrt(sum(b * b for b in v2))
    if n1 == 0.0 or n2 == 0.0:
        return 0.0
    return max(0.0, min(1.0, dot / (n1 * n2)))


def _init_empty_kb(scope: str, label: str, doc_name: str = "") -> Dict[str, Any]:
    return {
        "scope": scope,
        "label": label,
        "docName": doc_name,
        "storageMode": "both" if scope == "doc" else "knowledge_base",
        "pages": 1,
        "size": "",
        "chunksCount": 0,
        "summary": "",
        "sourceUrl": "",
        "updatedAt": int(time.time()),
        "nodes": [],
        "edges": [],
        "qaMemory": [],
    }


def _upsert_node(nodes: List[Dict[str, Any]], node: Dict[str, Any]) -> None:
    for idx, existing in enumerate(nodes):
        if existing.get("id") == node.get("id"):
            merged = {**existing, **node}
            nodes[idx] = merged
            return
    nodes.append(node)


def _upsert_edge(edges: List[Dict[str, Any]], source: str, target: str, relation: str, weight: float = 1.0) -> None:
    if source == target:
        return
    for edge in edges:
        if edge.get("source") == source and edge.get("target") == target and edge.get("relation") == relation:
            edge["weight"] = round(float(edge.get("weight", 1.0)) + 0.25, 2)
            return
    edges.append({
        "id": f"edge_{hashlib.sha1(f'{source}:{target}:{relation}'.encode()).hexdigest()[:10]}",
        "source": source,
        "target": target,
        "relation": relation,
        "weight": weight,
    })


def index_document_knowledge_graph(
    user_id: Optional[str],
    doc_name: str,
    chunks: List[Dict[str, Any]],
    storage_mode: str = "both",
    summary: str = "",
    pages: int = 1,
    size: str = "",
    source_url: str = "",
) -> Dict[str, Any]:
    """
    Builds or updates an isolated Knowledge Graph for a single uploaded document,
    preserving any previously curated qaMemory nodes for that document.
    """
    mode = storage_mode if storage_mode in ("vector", "knowledge_base", "both") else "both"
    path = _doc_kb_path(user_id, doc_name)
    existing = _read_json(path, _init_empty_kb("doc", doc_name, doc_name=doc_name))
    preserved_qas = list(existing.get("qaMemory") or [])

    doc_node_id = f"doc_{_safe_doc_slug(doc_name)}"
    nodes: List[Dict[str, Any]] = [
        {
            "id": doc_node_id,
            "type": "document",
            "label": doc_name,
            "summary": (summary or existing.get("summary") or "")[:360],
            "pages": pages,
            "storageMode": mode,
        }
    ]
    edges: List[Dict[str, Any]] = []
    entity_counts: Dict[str, int] = {}

    for idx, ch in enumerate(chunks[:MAX_CHUNKS_PER_DOC_KB]):
        txt = str(ch.get("text") or "").strip()
        if not txt:
            continue
        p_num = int(ch.get("page", 1))
        ents = extract_entities_deterministic(txt, max_items=8)
        fact_id = f"fact_{idx}_{p_num}"
        _upsert_node(
            nodes,
            {
                "id": fact_id,
                "type": "fact",
                "label": f"Page {p_num} • Segment {idx + 1}",
                "page": p_num,
                "text": txt[:1150],
                "entities": ents,
                "sourceUrl": str(ch.get("sourceUrl") or source_url or ""),
            },
        )
        _upsert_edge(edges, doc_node_id, fact_id, "HAS_FACT", weight=1.0)

        ent_ids: List[str] = []
        for ent in ents:
            eid = _entity_id(ent)
            ent_ids.append(eid)
            entity_counts[eid] = entity_counts.get(eid, 0) + 1
            _upsert_node(
                nodes,
                {
                    "id": eid,
                    "type": "entity",
                    "label": ent,
                    "mentions": entity_counts[eid],
                },
            )
            _upsert_edge(edges, doc_node_id, eid, "HAS_ENTITY", weight=1.0)
            _upsert_edge(edges, fact_id, eid, "MENTIONS", weight=1.0)

        for i in range(len(ent_ids)):
            for j in range(i + 1, min(len(ent_ids), i + 4)):
                _upsert_edge(edges, ent_ids[i], ent_ids[j], "CO_OCCURS", weight=0.6)

    # Re-attach preserved curated Q&A nodes + links
    for qa in preserved_qas:
        qa_id = str(qa.get("id") or "")
        if not qa_id:
            continue
        _upsert_node(
            nodes,
            {
                "id": qa_id,
                "type": "qa",
                "label": str(qa.get("question") or "")[:64],
                "question": qa.get("question", ""),
                "answer": qa.get("answer", ""),
                "entities": qa.get("entities", []),
            },
        )
        _upsert_edge(edges, doc_node_id, qa_id, "HAS_QA", weight=1.2)
        for ent in qa.get("entities") or []:
            eid = _entity_id(str(ent))
            _upsert_node(
                nodes,
                {
                    "id": eid,
                    "type": "entity",
                    "label": str(ent),
                    "mentions": entity_counts.get(eid, 1),
                },
            )
            _upsert_edge(edges, qa_id, eid, "ASKED_ABOUT", weight=1.1)

    record = {
        "scope": "doc",
        "label": doc_name,
        "docName": doc_name,
        "storageMode": mode,
        "pages": pages,
        "size": size,
        "chunksCount": len(chunks),
        "summary": summary or (chunks[0].get("text", "")[:220] + "..." if chunks else ""),
        "sourceUrl": source_url,
        "updatedAt": int(time.time()),
        "nodes": nodes,
        "edges": edges,
        "qaMemory": preserved_qas,
    }
    _write_json(path, record)
    return record


def get_document_kb_meta(user_id: Optional[str], doc_name: str) -> Optional[Dict[str, Any]]:
    path = _doc_kb_path(user_id, doc_name)
    if not path.exists():
        return None
    rec = _read_json(path, {})
    if not rec:
        return None
    nodes = rec.get("nodes") or []
    return {
        "id": f"kb_doc_{_safe_doc_slug(doc_name)}",
        "name": rec.get("docName") or doc_name,
        "storageMode": rec.get("storageMode") or "both",
        "pages": int(rec.get("pages") or 1),
        "size": rec.get("size") or "Indexed",
        "chunksCount": int(rec.get("chunksCount") or 0),
        "summary": rec.get("summary") or "",
        "sourceUrl": rec.get("sourceUrl") or "",
        "qaCount": len(rec.get("qaMemory") or []),
        "entityCount": sum(1 for n in nodes if n.get("type") == "entity"),
        "factCount": sum(1 for n in nodes if n.get("type") == "fact"),
        "updatedAt": int(rec.get("updatedAt") or 0),
    }


def list_document_kb_records(user_id: Optional[str]) -> List[Dict[str, Any]]:
    docs_dir = _user_kb_dir(user_id) / "docs"
    if not docs_dir.exists():
        return []
    out: List[Dict[str, Any]] = []
    for f in sorted(docs_dir.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        rec = _read_json(f, {})
        doc_name = rec.get("docName")
        if not doc_name:
            continue
        nodes = rec.get("nodes") or []
        out.append({
            "id": f"kb_doc_{_safe_doc_slug(doc_name)}",
            "name": doc_name,
            "size": rec.get("size") or "KB Graph",
            "pages": int(rec.get("pages") or 1),
            "words": 0,
            "chunksCount": int(rec.get("chunksCount") or 0),
            "hasChartData": False,
            "summary": rec.get("summary") or f"Knowledge Graph index for {doc_name}.",
            "sourceUrl": rec.get("sourceUrl") or "",
            "storageMode": rec.get("storageMode") or "knowledge_base",
            "status": (
                "Graph KB Only"
                if rec.get("storageMode") == "knowledge_base"
                else "Hybrid (Vector + KB)"
            ),
            "vectorStore": (
                "Knowledge Base Graph"
                if rec.get("storageMode") == "knowledge_base"
                else "Vector + KB"
            ),
            "qaCount": len(rec.get("qaMemory") or []),
            "entityCount": sum(1 for n in nodes if n.get("type") == "entity"),
            "timestamp": int(rec.get("updatedAt") or 0),
        })
    return out


async def save_qa_to_knowledge_base(
    user_id: Optional[str],
    scope: str,
    question: str,
    answer: str,
    doc_name: str = "",
    model_used: str = "",
    validation: Optional[Dict[str, Any]] = None,
    query_intent: str = "factual",
    sensitivity_mode: str = "",
    hitl_choice: str = "",
) -> Dict[str, Any]:
    """
    Saves a curated Question + Answer pair strictly into either:
      - scope="chat": standalone Chat Knowledge Base (chat_kb.json)
      - scope="doc": isolated per-document Knowledge Base (docs/<doc_slug>.json)
    """
    clean_scope = "doc" if scope == "doc" and doc_name.strip() else "chat"
    safe_q = redact_sensitive_text((question or "").strip())
    safe_a = redact_sensitive_text((answer or "").strip())
    safe_a, _ = guardrail_engine.sanitize_output(safe_a, profile="chat")

    if not safe_q or not safe_a:
        raise ValueError("Both question and answer are required to save to Knowledge Base.")

    path = _doc_kb_path(user_id, doc_name) if clean_scope == "doc" else _chat_kb_path(user_id)
    default_label = doc_name if clean_scope == "doc" else "Chat Knowledge Base"
    kb = _read_json(path, _init_empty_kb(clean_scope, default_label, doc_name=doc_name))

    nodes: List[Dict[str, Any]] = list(kb.get("nodes") or [])
    edges: List[Dict[str, Any]] = list(kb.get("edges") or [])
    qas: List[Dict[str, Any]] = list(kb.get("qaMemory") or [])

    hub_id = f"doc_{_safe_doc_slug(doc_name)}" if clean_scope == "doc" else "chat_kb_hub"
    _upsert_node(
        nodes,
        {
            "id": hub_id,
            "type": "document" if clean_scope == "doc" else "chat_hub",
            "label": default_label,
            "summary": kb.get("summary") or (
                "Standalone Chat Knowledge Base (curated Q&A insights)"
                if clean_scope == "chat"
                else f"Isolated Knowledge Base for {doc_name}"
            ),
        },
    )

    norm_q = _normalize_question(safe_q)
    entities = extract_entities_deterministic(f"{safe_q}\n{safe_a}", max_items=10)

    q_vecs, _ = await generate_embeddings_batch([safe_q])
    q_emb = q_vecs[0] if q_vecs else []

    existing_qa = next(
        (
            item
            for item in qas
            if item.get("normalizedQuestion") == norm_q
            and (item.get("sensitivityMode") or "") == (sensitivity_mode or "")
            and (item.get("hitlChoice") or "") == (hitl_choice or "")
        ),
        None,
    )

    qa_id = existing_qa["id"] if existing_qa else f"qa_{uuid.uuid4().hex[:10]}"
    qa_entry = {
        "id": qa_id,
        "scope": clean_scope,
        "docName": doc_name if clean_scope == "doc" else "",
        "question": safe_q,
        "normalizedQuestion": norm_q,
        "answer": safe_a,
        "entities": entities,
        "embedding": q_emb,
        "modelUsed": model_used,
        "queryIntent": query_intent,
        "sensitivityMode": sensitivity_mode or "",
        "hitlChoice": hitl_choice or "",
        "validation": validation or {},
        "savedAt": int(time.time()),
    }

    if existing_qa:
        idx = qas.index(existing_qa)
        qas[idx] = qa_entry
    else:
        qas.insert(0, qa_entry)
        if len(qas) > MAX_QA_PER_KB:
            qas = qas[:MAX_QA_PER_KB]

    _upsert_node(
        nodes,
        {
            "id": qa_id,
            "type": "qa",
            "label": safe_q[:64] + ("..." if len(safe_q) > 64 else ""),
            "question": safe_q,
            "answer": safe_a,
            "entities": entities,
            "savedAt": qa_entry["savedAt"],
        },
    )
    _upsert_edge(edges, hub_id, qa_id, "HAS_QA" if clean_scope == "doc" else "SAVED_IN_CHAT", weight=1.2)

    ent_set = {e.lower() for e in entities}
    for ent in entities:
        eid = _entity_id(ent)
        existing_ent = next((n for n in nodes if n.get("id") == eid), None)
        mentions = int(existing_ent.get("mentions", 0)) + 1 if existing_ent else 1
        _upsert_node(nodes, {"id": eid, "type": "entity", "label": ent, "mentions": mentions})
        _upsert_edge(edges, qa_id, eid, "ASKED_ABOUT", weight=1.1)

    # Neural link between saved Q&As inside the same scope when sharing >= 2 concepts
    for other in qas:
        if other.get("id") == qa_id:
            continue
        other_ents = {str(e).lower() for e in (other.get("entities") or [])}
        if len(ent_set & other_ents) >= 2:
            _upsert_edge(edges, qa_id, str(other["id"]), "SIMILAR_TOPIC", weight=0.9)

    kb["nodes"] = nodes
    kb["edges"] = edges
    kb["qaMemory"] = qas
    kb["updatedAt"] = int(time.time())
    _write_json(path, kb)

    return {
        "success": True,
        "scope": clean_scope,
        "docName": doc_name if clean_scope == "doc" else "",
        "nodeId": qa_id,
        "entities": entities,
        "qaCount": len(qas),
        "nodeCount": len(nodes),
        "edgeCount": len(edges),
    }


async def match_document_qa_memory(
    user_id: Optional[str],
    doc_name: str,
    query: str,
    sensitivity_mode: str = "",
    hitl_choice: str = "",
) -> Optional[Dict[str, Any]]:
    """
    Checks ONLY <doc_name>'s isolated KB for an exact or near-identical previously
    saved Q&A (>= 0.90 cosine + lexical/entity overlap) so Vector DB & LLM can be skipped.
    """
    path = _doc_kb_path(user_id, doc_name)
    if not path.exists():
        return None
    kb = _read_json(path, {})
    qas: List[Dict[str, Any]] = kb.get("qaMemory") or []
    if not qas:
        return None

    norm_q = _normalize_question(query)
    if not norm_q:
        return None

    filtered = [
        q
        for q in qas
        if (q.get("sensitivityMode") or "") == (sensitivity_mode or "")
        and (q.get("hitlChoice") or "") == (hitl_choice or "")
    ]
    if not filtered:
        return None

    # 1. Exact normalized text match
    for item in filtered:
        if item.get("normalizedQuestion") == norm_q:
            return {
                "matched": item,
                "similarity": 1.0,
                "matchType": "exact",
            }

    # 2. Strict semantic + lexical overlap match (>= 0.90 cosine & >= 0.50 Jaccard/containment)
    q_terms = set(_tokenize_terms(query))
    q_vecs, _ = await generate_embeddings_batch([query])
    q_emb = q_vecs[0] if q_vecs else []

    best_item: Optional[Dict[str, Any]] = None
    best_score = 0.0
    for item in filtered:
        saved_q = str(item.get("question") or "")
        s_terms = set(_tokenize_terms(saved_q))
        if not q_terms or not s_terms:
            continue
        inter = len(q_terms & s_terms)
        containment = max(inter / len(q_terms), inter / len(s_terms))
        jaccard = inter / len(q_terms | s_terms)
        if containment < 0.55 and jaccard < 0.45:
            continue
        cos = _cosine_sim(q_emb, item.get("embedding") or []) if q_emb else 0.0
        combined = 0.7 * cos + 0.3 * jaccard
        if (cos >= 0.90 or jaccard >= 0.72) and combined > best_score:
            best_score = combined
            best_item = item

    if best_item is not None:
        return {
            "matched": best_item,
            "similarity": round(min(0.99, best_score), 4),
            "matchType": "semantic_kb",
        }
    return None


def _collect_graph_fact_matches(
    kb: Dict[str, Any],
    query: str,
) -> List[Tuple[float, Dict[str, Any]]]:
    nodes: List[Dict[str, Any]] = kb.get("nodes") or []
    edges: List[Dict[str, Any]] = kb.get("edges") or []
    fact_nodes = {str(n["id"]): n for n in nodes if n.get("type") == "fact"}
    if not fact_nodes:
        return []

    entity_nodes = {str(n["id"]): n for n in nodes if n.get("type") == "entity"}
    q_terms = set(_tokenize_terms(query))
    q_entities = {e.lower() for e in extract_entities_deterministic(query, max_items=8)}

    # Adjacency: entity -> connected fact IDs & neighbor entities
    entity_to_facts: Dict[str, List[str]] = {}
    entity_neighbors: Dict[str, List[str]] = {}
    for e in edges:
        src = str(e.get("source") or "")
        tgt = str(e.get("target") or "")
        rel = str(e.get("relation") or "")
        if rel == "MENTIONS" and src in fact_nodes and tgt in entity_nodes:
            entity_to_facts.setdefault(tgt, []).append(src)
        elif rel == "CO_OCCURS":
            entity_neighbors.setdefault(src, []).append(tgt)
            entity_neighbors.setdefault(tgt, []).append(src)

    matched_entities: Dict[str, float] = {}
    for eid, enode in entity_nodes.items():
        elabel = str(enode.get("label") or "").lower()
        eterms = set(_tokenize_terms(elabel))
        if elabel in q_entities or (elabel and elabel in query.lower()):
            matched_entities[eid] = 1.0
        elif eterms and q_terms and (eterms & q_terms):
            overlap = len(eterms & q_terms) / len(eterms)
            matched_entities[eid] = max(matched_entities.get(eid, 0.0), 0.7 * overlap)

    # 1-hop entity expansion
    expanded_entities = dict(matched_entities)
    for eid, score in matched_entities.items():
        for nbr in entity_neighbors.get(eid, []):
            expanded_entities[nbr] = max(expanded_entities.get(nbr, 0.0), score * 0.55)

    fact_graph_scores: Dict[str, float] = {}
    for eid, escore in expanded_entities.items():
        for fid in entity_to_facts.get(eid, []):
            fact_graph_scores[fid] = fact_graph_scores.get(fid, 0.0) + escore

    scored_facts: List[Tuple[float, Dict[str, Any]]] = []
    for fid, fnode in fact_nodes.items():
        txt = str(fnode.get("text") or "")
        f_terms = set(_tokenize_terms(txt))
        lex_overlap = (len(q_terms & f_terms) / len(q_terms)) if q_terms else 0.0
        graph_sig = min(1.0, fact_graph_scores.get(fid, 0.0) / 2.2)
        score = round(0.58 * graph_sig + 0.42 * lex_overlap, 4)
        scored_facts.append((
            score,
            {
                "id": fid,
                "page": int(fnode.get("page") or 1),
                "text": txt,
                "sourceUrl": fnode.get("sourceUrl") or "",
                "denseScore": score,
                "rerankScore": max(0.05, min(0.99, score)),
                "graphBoost": True,
            },
        ))

    scored_facts.sort(key=lambda pair: pair[0], reverse=True)
    return scored_facts


def retrieve_from_document_graph(
    user_id: Optional[str],
    doc_name: str,
    query: str,
    top_k: int = 8,
    focus_page: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Graph-native retrieval for Knowledge Base Graph Only mode (0 Vector DB):
      - Matches query entities & terms
      - Expands 1-hop graph neighbors
      - Ensures full-doc coverage for analytical/broad summary prompts
    """
    path = _doc_kb_path(user_id, doc_name)
    kb = _read_json(path, {})
    is_analytical = _is_analytical_eval_query(query)
    is_broad = _is_broad_summary_query(query)
    intent = "analytical" if is_analytical else ("summary" if is_broad else "factual")

    scored = _collect_graph_fact_matches(kb, query)
    if focus_page is not None:
        focused = [(s, c) for s, c in scored if int(c.get("page", 1)) == focus_page]
        if focused:
            scored = focused

    all_candidates = [c for _, c in scored]
    effective_top_k = max(top_k, 10) if ((is_analytical or is_broad) and focus_page is None) else top_k

    if (is_analytical or is_broad) and focus_page is None and len(all_candidates) > effective_top_k:
        # Blend top graph-matched facts with page-diverse facts
        page_seen = set()
        selected: List[Dict[str, Any]] = []
        for ch in sorted(all_candidates, key=lambda item: (int(item.get("page", 1)), -float(item.get("rerankScore", 0.0)))):
            pg = int(ch.get("page", 1))
            if pg not in page_seen:
                page_seen.add(pg)
                selected.append(ch)
            if len(selected) >= effective_top_k:
                break
        if len(selected) < effective_top_k:
            seen_ids = {c["id"] for c in selected}
            for ch in all_candidates:
                if ch["id"] not in seen_ids:
                    selected.append(ch)
                    seen_ids.add(ch["id"])
                if len(selected) >= effective_top_k:
                    break
    else:
        selected = all_candidates[:effective_top_k]

    top_sim = float(selected[0]["rerankScore"]) if selected else 0.0
    return {
        "chunks": selected,
        "allCandidates": all_candidates[:max(12, effective_top_k * 2)],
        "candidatesScanned": len(all_candidates),
        "vectorStoreUsed": "Knowledge Base Graph",
        "embeddingModel": "Graph Entity + 1-Hop Index",
        "rerankerUsed": "Graph 1-Hop Entity Traversal",
        "queryIntent": intent,
        "topSimilarity": round(top_sim, 4),
    }


def get_graph_boost_chunks(
    user_id: Optional[str],
    doc_name: str,
    query: str,
    existing_chunks: List[Dict[str, Any]],
    top_k: int = 4,
) -> List[Dict[str, Any]]:
    """Returns extra graph-connected fact chunks for Hybrid (Vector + Graph KB) mode."""
    path = _doc_kb_path(user_id, doc_name)
    if not path.exists():
        return []
    kb = _read_json(path, {})
    scored = _collect_graph_fact_matches(kb, query)
    existing_sigs = {str(c.get("text") or "")[:120].lower() for c in existing_chunks}
    extras: List[Dict[str, Any]] = []
    for score, ch in scored:
        if score <= 0.12:
            continue
        sig = str(ch.get("text") or "")[:120].lower()
        if sig in existing_sigs:
            continue
        extras.append(ch)
        existing_sigs.add(sig)
        if len(extras) >= top_k:
            break
    return extras


def list_kb_scopes(user_id: Optional[str]) -> List[Dict[str, Any]]:
    scopes: List[Dict[str, Any]] = []
    chat_kb = _read_json(_chat_kb_path(user_id), _init_empty_kb("chat", "Chat Knowledge Base"))
    chat_nodes = chat_kb.get("nodes") or []
    scopes.append({
        "scope": "chat",
        "docName": "",
        "label": "Chat Knowledge Base",
        "storageMode": "knowledge_base",
        "qaCount": len(chat_kb.get("qaMemory") or []),
        "entityCount": sum(1 for n in chat_nodes if n.get("type") == "entity"),
        "factCount": 0,
        "edgeCount": len(chat_kb.get("edges") or []),
        "updatedAt": int(chat_kb.get("updatedAt") or 0),
    })

    for doc_meta in list_document_kb_records(user_id):
        path = _doc_kb_path(user_id, doc_meta["name"])
        rec = _read_json(path, {})
        nodes = rec.get("nodes") or []
        scopes.append({
            "scope": "doc",
            "docName": doc_meta["name"],
            "label": doc_meta["name"],
            "storageMode": doc_meta.get("storageMode") or "both",
            "qaCount": len(rec.get("qaMemory") or []),
            "entityCount": sum(1 for n in nodes if n.get("type") == "entity"),
            "factCount": sum(1 for n in nodes if n.get("type") == "fact"),
            "edgeCount": len(rec.get("edges") or []),
            "updatedAt": int(rec.get("updatedAt") or 0),
        })
    return scopes


def get_kb_graph_view(user_id: Optional[str], scope: str = "chat", doc_name: str = "") -> Dict[str, Any]:
    clean_scope = "doc" if scope == "doc" and doc_name.strip() else "chat"
    path = _doc_kb_path(user_id, doc_name) if clean_scope == "doc" else _chat_kb_path(user_id)
    label = doc_name if clean_scope == "doc" else "Chat Knowledge Base"
    kb = _read_json(path, _init_empty_kb(clean_scope, label, doc_name=doc_name))

    raw_nodes: List[Dict[str, Any]] = kb.get("nodes") or []
    raw_edges: List[Dict[str, Any]] = kb.get("edges") or []
    qas_out = [
        {
            "id": q.get("id"),
            "question": q.get("question", ""),
            "answer": q.get("answer", ""),
            "entities": q.get("entities") or [],
            "modelUsed": q.get("modelUsed") or "",
            "queryIntent": q.get("queryIntent") or "factual",
            "savedAt": q.get("savedAt") or 0,
            "validation": q.get("validation") or {},
        }
        for q in (kb.get("qaMemory") or [])
    ]

    # Cap visual nodes to keep SVG crisp while ranking hubs, QAs, top entities, and top facts
    hubs = [n for n in raw_nodes if n.get("type") in ("document", "chat_hub")]
    qa_nodes = [n for n in raw_nodes if n.get("type") == "qa"][:16]
    ent_nodes = sorted(
        [n for n in raw_nodes if n.get("type") == "entity"],
        key=lambda n: int(n.get("mentions", 1)),
        reverse=True,
    )[:20]
    fact_nodes = [n for n in raw_nodes if n.get("type") == "fact"][:12]
    vis_nodes = hubs + qa_nodes + ent_nodes + fact_nodes
    vis_ids = {str(n.get("id")) for n in vis_nodes}
    vis_edges = [
        e for e in raw_edges if str(e.get("source")) in vis_ids and str(e.get("target")) in vis_ids
    ][:80]

    return {
        "scope": clean_scope,
        "docName": doc_name if clean_scope == "doc" else "",
        "label": kb.get("label") or label,
        "storageMode": kb.get("storageMode") or ("both" if clean_scope == "doc" else "knowledge_base"),
        "summary": kb.get("summary") or "",
        "nodes": vis_nodes,
        "edges": vis_edges,
        "qas": qas_out,
        "stats": {
            "totalNodes": len(raw_nodes),
            "totalEdges": len(raw_edges),
            "qaCount": len(qas_out),
            "entityCount": sum(1 for n in raw_nodes if n.get("type") == "entity"),
            "factCount": sum(1 for n in raw_nodes if n.get("type") == "fact"),
        },
    }


def query_kb_entries(
    user_id: Optional[str],
    scope: str,
    query: str,
    doc_name: str = "",
) -> List[Dict[str, Any]]:
    clean_scope = "doc" if scope == "doc" and doc_name.strip() else "chat"
    path = _doc_kb_path(user_id, doc_name) if clean_scope == "doc" else _chat_kb_path(user_id)
    kb = _read_json(path, {})
    qas = kb.get("qaMemory") or []
    q_terms = set(_tokenize_terms(query))
    q_low = (query or "").strip().lower()
    if not q_low:
        return [
            {k: v for k, v in item.items() if k != "embedding"}
            for item in qas
        ]

    scored: List[Tuple[float, Dict[str, Any]]] = []
    for item in qas:
        haystack = f"{item.get('question', '')} {item.get('answer', '')} {' '.join(item.get('entities') or [])}".lower()
        h_terms = set(_tokenize_terms(haystack))
        overlap = (len(q_terms & h_terms) / len(q_terms)) if q_terms else 0.0
        sub_bonus = 0.35 if q_low in haystack else 0.0
        sc = overlap + sub_bonus
        if sc > 0.05:
            scored.append((sc, {k: v for k, v in item.items() if k != "embedding"}))
    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [item for _, item in scored]


def delete_kb_node(user_id: Optional[str], node_id: str, scope: str = "chat", doc_name: str = "") -> bool:
    clean_scope = "doc" if scope == "doc" and doc_name.strip() else "chat"
    path = _doc_kb_path(user_id, doc_name) if clean_scope == "doc" else _chat_kb_path(user_id)
    if not path.exists():
        return False
    kb = _read_json(path, {})
    nodes = kb.get("nodes") or []
    edges = kb.get("edges") or []
    qas = kb.get("qaMemory") or []

    target_is_qa = any(str(n.get("id")) == node_id and n.get("type") == "qa" for n in nodes) or any(
        str(q.get("id")) == node_id for q in qas
    )
    if not target_is_qa:
        return False

    new_qas = [q for q in qas if str(q.get("id")) != node_id]
    new_nodes = [n for n in nodes if str(n.get("id")) != node_id]
    new_edges = [e for e in edges if str(e.get("source")) != node_id and str(e.get("target")) != node_id]
    changed = (len(new_qas) != len(qas)) or (len(new_nodes) != len(nodes))
    if changed:
        kb["qaMemory"] = new_qas
        kb["nodes"] = new_nodes
        kb["edges"] = new_edges
        kb["updatedAt"] = int(time.time())
        _write_json(path, kb)
    return changed


def delete_document_kb(user_id: Optional[str], doc_name: str) -> bool:
    path = _doc_kb_path(user_id, doc_name)
    if path.exists():
        path.unlink()
        return True
    return False
