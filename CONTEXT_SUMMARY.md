# AuraAI & workflowsAURA — Application Context Summary

> **Scope**: Full technical context of the application in `AI-Application/` and its sibling local microservices (`langflow/`, `presenton/`, Ollama `auraai` Modelfile) within `venkyAi/`.

---

## 1. High-Level Overview

**AuraAI** (also branded **workflowsAURA** for its automation suite) is a full-stack, multi-model AI workspace and orchestration platform. It unifies:

- **Multi-Model AI Chat** with SSE streaming, multimodal attachments, live web search grounding, inline image generation, interactive charts, 30+ slash commands, response diagnosis telemetry, and **Human-in-the-Loop (HITL)** architectural pause/resume.
- **Bring-Your-Own-Key (BYOK) & OpenAI-Compatible Gateway** supporting AES-256-GCM encrypted credentials across 13 cloud providers plus local **Ollama** / **vLLM** clusters, alongside user-issued `sk-aura-...` developer API keys.
- **Document Analysis & Hybrid RAG** (local disk **FAISS** or **Qdrant / Pinecone / PostgreSQL pgvector**, dense + BM25 retrieval, reranking, Notion/Confluence sync, sensitivity HITL guardrails, and faithfulness scoring).
- **Neural Knowledge Base (Graphify)** providing opt-in per-user and per-document entity/fact graphs and a 0-token curated Q&A memory cache.
- **Specialized AI Studios**: Sandboxed multi-language Code Assistant, OWASP/Git-integrated Code Review Agent, Prompt Testing & Versioning Studio, `workflowsAURA` visual DAG builder + embedded **LangFlow**, and AI Slide & Doc Studio powered by embedded **Presenton**.
- **Enterprise Governance & Metering**: Tiered credit wallet with atomic ledger accounting, distributed Redis sliding-window rate limiting, input/output security guardrails, circuit-breaking LLM load balancing, semantic prompt caching, and an Admin Console.

---

## 2. Repository & Workspace Structure

```text
venkyAi/
├── AI-Application/                  # Main AuraAI full-stack application
│   ├── src/                         # React 19 + TypeScript + Vite + Tailwind v4 SPA
│   │   ├── App.tsx                  # Auth gate, AppProvider, view router, layout shell
│   │   ├── context/AppContext.tsx   # Global state, streaming, BYOK, plugins, credits, sandbox
│   │   ├── types/index.ts           # TypeScript domain interfaces
│   │   ├── lib/                     # apiConfig.ts, byokProviders.ts, slashCommands.ts, mockData.ts
│   │   └── components/
│   │       ├── Navbar.tsx           # Global search, role toggle, theme, credits, profile
│   │       ├── Sidebar.tsx          # Navigation groups, Recents flyout, Cmd/Ctrl+K shortcut
│   │       ├── RightPanel.tsx       # Active API keys, quota bar, active sessions
│   │       ├── SlashCommandMenu.tsx # Slash command autocomplete popup
│   │       ├── chat/HITLQuestionCard.tsx
│   │       ├── modals/DiagnosisModal.tsx
│   │       └── views/               # 19 feature views (Chat, Home, RAG, KB, Code, Admin, etc.)
│   ├── backend/                     # FastAPI Python backend
│   │   ├── app/
│   │   │   ├── main.py              # FastAPI app, middleware, router mounting, /health, /gateway/status
│   │   │   ├── api/                 # 16 route modules (/api/v1/* and /v1/*)
│   │   │   ├── core/                # config, database, redis, security, rate_limiter, guardrails,
│   │   │   │                        # load_balancer, router, cache, context_optimizer,
│   │   │   │                        # byok_store, plugin_store, url_guard
│   │   │   ├── models/all_models.py # 22 SQLAlchemy ORM models
│   │   │   ├── schemas/all_schemas.py
│   │   │   └── services/            # vector_rag.py, knowledge_graph.py, web_search.py, image_gen.py
│   │   ├── data/                    # Persistent FAISS indexes, knowledge graphs, encrypted vaults
│   │   ├── nginx/nginx.conf         # Production Layer-7 reverse proxy (SSE unbuffered)
│   │   ├── tests/                   # Pytest & unittest suites (test_api.py, test_gateway_layers.py)
│   │   ├── Dockerfile & docker-compose.yml
│   │   └── requirements.txt
│   ├── server.ts                    # Optional standalone Node/Express + Vite dev/demo server
│   ├── vite.config.ts               # Dev server (port 5174) with /api proxy -> :8000
│   ├── vercel.json                  # Vercel SPA & API rewrite config
│   └── package.json
├── langflow/                        # Embedded Official LangFlow microservice (backend :7860, UI :3000/3001)
├── presenton/                       # Embedded Presenton Slide Studio (FastAPI :5001, Next.js :3001)
├── Modelfile_AuraAi                 # Ollama Modelfile (FROM qwen2.5-coder:3b)
├── create_auraai_model.ps1          # Registers custom `auraai` model in Ollama
└── start_langflow.ps1               # Starts LangFlow backend on 127.0.0.1:7860
```

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 7, Vite 8, Tailwind CSS v4, `motion`, `lucide-react`, `recharts`, `react-markdown`, `remark-gfm`, `jspdf`, `html2canvas`, `pptxgenjs`, `canvas-confetti` |
| **Backend API** | Python 3.12, FastAPI, Uvicorn, Pydantic v2 (`pydantic-settings`), SQLAlchemy 2.0 Async, Alembic |
| **Databases & Cache** | PostgreSQL 16 (`asyncpg` / `psycopg2-binary`), SQLite (`aiosqlite` supported), Redis 7 (`redis.asyncio` with automatic in-memory fallback via `ResilientRedisClient`) |
| **AI & Vector Engines** | `google-genai`, `openai`, `anthropic`, Ollama REST API, vLLM OpenAI-compatible clusters, `faiss-cpu`, `numpy`, Qdrant, Pinecone, `pgvector` |
| **Security & Crypto** | AES-256-GCM (`cryptography`), PBKDF2-SHA256 / Bcrypt password hashing, Redis session tokens, `sk-aura-...` API keys, SSRF URL guard |
| **Deployment / Proxy** | Nginx (`backend/nginx/nginx.conf`), Docker Compose (Backend + Postgres + Redis + Ollama), Vercel (Frontend), Render (`render.yaml` / `Procfile`), Hugging Face Spaces (LangFlow) |

---

## 4. Core System Architecture

```text
+-------------------------------------------------------------------------+
|                    AuraAI Frontend (React 19 + Vite :5174)              |
|   AppContext | ChatView | DocAnalysis | KnowledgeBase | CodeReview      |
|   PromptStudio | WorkflowBuilder (iframe) | PresentationStudio (iframe) |
+---------------------------+---------------------------+-----------------+
                            | /api/* & /v1/*            | iframes + postMessage
                            v                           v
+---------------------------+-------------+   +---------------------------+
|         FastAPI Gateway (:8000)         |   |  Sibling Microservices    |
|  1. CORS + Sliding-Window Rate Limiter  |   |  - LangFlow (:7860/:3000) |
|  2. Input Guardrails & Injection Block  |   |  - Presenton (:5001/:3001)|
|  3. Semantic Prompt Cache (Redis/RAM)   |   +-------------+-------------+
|  4. Auth (Session Token / sk-aura- Key) |                 ^
|  5. LLM Load Balancer & Circuit Breaker |                 | proxy / sync
+------+-------------+-------------+------+-----------------+
       |             |             |
       v             v             v
+------------+ +-----------+ +--------------------------------------------+
| PostgreSQL | |   Redis   | | Inference & Retrieval Backends             |
| 22 Tables  | | Sessions, | | - Local: Ollama (:11434) / vLLM Nodes      |
| Credits &  | | RateLimit,| | - Cloud: Gemini + 13 BYOK Providers        |
| Prompts    | | Cache, CB | | - RAG: FAISS / Qdrant / Pinecone / pgvector|
+------------+ +-----------+ +--------------------------------------------+
```

### Gateway & Resilience Pipeline (`backend/app/core/`)

1. **Sliding-Window Rate Limiter (`rate_limiter.py`)**:
   - Uses Redis Sorted Sets (`rl:{bucket}:{subject}`) with an asyncio in-memory fallback.
   - Buckets: `auth_strict` (15 req/min/IP), `code_sandbox` (15 auth / 8 anon per min), `ai_inference` (60 auth / 25 anon per min), `microservice_sync` (120 req/min), `api_general` (180 auth / 90 anon per min). Status/health routes are exempt.
2. **Input & Output Guardrails (`guardrails.py`)**:
   - Enforces a 64,000-character input cap and blocks prompt-injection/jailbreak signatures (`system_override`, `prompt_extraction`, `jailbreak_roleplay`, `chat_delimiter_spoof`).
   - Supports two profiles: `"chat"` (redacts API keys, private keys, DB connection URIs, JWTs, SSNs on input and output) and `"code_review"` (preserves pasted secrets/vulnerabilities so the analyzer detects them while still masking server `.env` secrets on output).
   - `StreamingOutputGuardrail` buffers a 72-char rolling tail window during SSE streaming so secrets split across chunks are redacted before emission.
3. **Semantic Response Cache (`cache.py`)**:
   - SHA-256 hashes normalized `(model_id, prompt)` in local RAM (24h TTL) and Redis (7d TTL) for 0-credit instant SSE cache hits (bypassed for file attachments and `/image` requests).
4. **LLM Load Balancer & Circuit Breaker (`load_balancer.py`)**:
   - Tracks per-endpoint health, consecutive failures, and EWMA latency (`latency_ewma_ms`). Trips circuit `OPEN` for 60s after 3 failures (shared via Redis `cb:llm:{endpoint_id}`).
   - **Self-hosted routing**: Prefers `VLLM_NODES` if configured, failing over to `OLLAMA_NODES` / `OLLAMA_BASE_URL`.
   - **Gemini failover chain**: Cycles through `requested_model` -> `gemini-2.5-flash` -> `gemini-flash-latest` -> `gemini-flash-lite-latest` -> `gemini-2.0-flash`, and transparently falls back to vLLM or local Ollama on transient HTTP/capacity errors.
5. **Context Optimizer & Model Router (`context_optimizer.py`, `router.py`)**:
   - `ContextOptimizer` retains system messages + last 4 turns and summarizes older turns when exceeding token budgets.
   - `IntelligentModelRouter` classifies `auto` / `smart-router` prompts between local Qwen/Ollama models and Gemini.
6. **SSRF Protection (`url_guard.py`)**:
   - `validate_external_url()` rejects non-HTTP(S) schemes, embedded URL credentials, localhost/metadata hostnames, and private/loopback/link-local IPs (unless `ALLOW_PRIVATE_ENDPOINTS=true`).

---

## 5. Frontend Views & Capabilities (`src/App.tsx`, `src/components/views/`)

`AppView` routes across 19 view identifiers (`charts` maps directly to `ChatView`):

| View ID | Component | Core Capabilities |
| :--- | :--- | :--- |
| `home` | `HomeView.tsx` | Greeting dashboard, model/execution mode selector (`byok` vs `platform_managed`), file attachment, web search toggle, quick-launch starter cards |
| `chat` / `charts` | `ChatView.tsx` | SSE chat stream, Markdown/GFM rendering, Recharts (`json_chart`), inline generated images (`json_image`), 30+ slash commands, code-to-sandbox launch, edit/regenerate, `HITLQuestionCard`, `DiagnosisModal` |
| `explore` | `ExploreModelsView.tsx` | Browse local & cloud models, filter capabilities, switch active model (also syncs to Presenton) |
| `code-assistant` | `CodeAssistantView.tsx` | Interactive multi-language IDE & sandbox runner (Python, TypeScript, SQL, Java, C, C#) with preloaded templates (e.g., LangChain, Fibonacci) |
| `code-review` | `CodeReviewAgentView.tsx` | Hybrid static + LLM code/diff security & bug audit, repo/PR/branch browser (GitHub, GitLab, Bitbucket, Azure DevOps), full-branch scan, Jira/Linear ticket & Slack alert actions |
| `doc-analysis` | `DocumentAnalysisView.tsx` | Multi-format upload (PDF, DOCX, CSV/TSV, TXT, MD, JSON, code), storage mode picker (`vector` / `knowledge_base` / `both`), Notion/Confluence sync, grounded Q&A, HITL sensitivity controls, interactive document charts |
| `knowledge-base` | `KnowledgeBaseView.tsx` | Interactive graph explorer (only visible in sidebar when `plug_knowledge_graph` is enabled) for Chat Second Brain and per-document knowledge graphs |
| `prompt-studio` | `PromptStudioView.tsx` | Prompt projects, semantic versioning (`draft`/`staging`/`production`), `{{variable}}` templates, test case assertions (`contains`, `not_contains`, `json_valid`, `regex`, `llm_judge`), batch eval runs, AI prompt optimizer |
| `workflows` | `WorkflowBuilderView.tsx` | Dual mode: native 2D spatial workflow canvas + natural-language DAG compiler (`/api/v1/workflows/generate-from-text`), plus embedded LangFlow Studio iframe with `postMessage` billing |
| `presentation-studio` | `PresentationStudioView.tsx` | Embedded Presenton AI Slide Studio (`localhost:3001`), auto-syncs selected AuraAI model/key, bills `AURA_SLIDE_TOKEN_USAGE` events |
| `plugins` | `PluginMarketplaceView.tsx` | Configure, probe, enable/disable 13 built-in & external plugins with encrypted credential storage |
| `api-keys` | `ApiKeyManagerView.tsx` | Two tabs: **Developer Keys** (`sk-aura-...` + Python/Node/cURL/LangChain SDK snippets) and **External Keys (BYOK)** across 13 providers |
| `wallet` | `CreditWalletView.tsx` | Real-time credit balance, top-up packs, auditable `CreditLedgerEntry` history |
| `subscription` | `SubscriptionView.tsx` | Plan comparison and upgrades across `Free` ($0, 250 cr), `Plus` ($15/mo, 1,500 cr), `Pro` ($30/mo, 4,000 cr), and `Enterprise` ($99/mo, 15,000 cr) |
| `analytics` | `AnalyticsView.tsx` | Token consumption, model usage distribution, and cost/credit analytics |
| `admin` | `AdminConsoleView.tsx` | Live PostgreSQL metrics, Ollama cluster health, gateway telemetry (rate limiter, guardrails, circuit breakers), user management, credit grants, model pricing governance, audit logs |
| `account` | `AccountSettingsView.tsx` | Profile settings, active session management & revocation |
| `user-guide` | `UserGuideView.tsx` | Platform documentation & downloadable `AuraAI_User_Guide.pdf` |
| *(unauthenticated)* | `AuthView.tsx` | Sign up / login gateway when `isAuthenticated` is false |

---

## 6. Key Backend Subsystems & Services

### 6.1 Chat, Web Grounding, Image Gen & HITL (`api/chat.py`, `services/web_search.py`, `services/image_gen.py`)
- **Dual Execution Modes**:
  - `byok`: Resolves user's active encrypted key from Redis/file vault (`.byok_vault.json`) or PostgreSQL `EncryptedApiKey` with **0 platform credits** deducted.
  - `platform_managed`: Validates positive credit balance and bills `250 credits / 1M tokens` (minimum `0.01` credit) into `CreditLedgerEntry`.
- **Live Web Search Grounding (`web_search.py`)**: Triggered by `enableWebSearch` or real-time keywords (`live score`, `today`, `latest news`, `stock price`, etc.). Dispatches concurrently to **Tavily** (if `plug_tavily` or `TAVILY_API_KEY` is configured), **Serper** (`SERPER_API_KEY`), or **DuckDuckGo HTML** alongside **Google News RSS**, streaming `search_sources` SSE events.
- **Image Generation (`/image` / `plug_image`)**: Dynamically discovers image-capable models per provider key (`openrouter`, `openai`, `gemini`, `together`, `stability`, `huggingface`, `custom`) and emits a `json_image` block in chat.
- **Autonomous HITL (`hitl-resume`)**: High-intensity architectural queries or `/hitl` prompts emit a structured `hitl_question` block and `hitl_request` SSE event; user selections post to `/api/v1/chat/hitl-resume` to resume full code/design generation.

### 6.2 Hybrid Document RAG (`api/documents.py`, `services/vector_rag.py`)
- **Ingestion**: Parses PDF (`pypdf` / `pdfplumber`), DOCX (`python-docx`), CSV/TSV (up to 50,000 rows), and plain text/code into page-tracked chunks (1,100 chars, 150-word overlap) and detects chartable numeric metrics (`_has_chartable_data`).
- **Embeddings (`generate_embeddings_batch`)**: Tries Gemini `text-embedding-004` (batched, 768-d) -> local Ollama embed model -> deterministic 768-d L2-normalized unigram+bigram hash fallback.
- **Storage**: Per-user isolated disk **FAISS** (`IndexFlatIP` + `.chunks.json` in `backend/data/faiss_indexes/<user_slug>/`) by default, or **Qdrant**, **Pinecone**, or **PostgreSQL `pgvector`** when `plug_vectordb` is active.
- **Retrieval & Verification**: Hybrid dense vector + BM25 ranking -> lexical/entity (+ optional Cohere/LLM) reranking -> optional Graph Boost -> middle-layer HITL sensitivity/clarification check -> grounded LLM generation with corrective retry if `groundingScore < 55` or `numericGroundingPercent < 70`.

### 6.3 Neural Knowledge Base (`api/knowledge_base.py`, `services/knowledge_graph.py`)
- Opt-in (`plug_knowledge_graph`) per-user graph store in `backend/data/knowledge_graphs/<user_slug>/` (`chat_kb.json` and `docs/<doc_slug>.json`).
- Deterministically extracts domain entities, acronyms, and metrics into graph nodes (`document`, `chat_hub`, `fact`, `entity`, `qa`) and weighted edges (`HAS_FACT`, `MENTIONS`, `CO_OCCURS`, `HAS_QA`, `ASKED_ABOUT`, `SAVED_MEMORY`).
- Checks saved Q&A memory before invoking RAG/LLMs to serve verified repeat queries at **0 tokens**.

### 6.4 Plugins & BYOK Vaults (`core/plugin_store.py`, `core/byok_store.py`)
- **13 Catalog Plugins**: `plug_search`, `plug_doc`, `plug_code`, `plug_image`, `plug_vectordb`, `plug_notion` (Notion/Confluence), `plug_github` (GitHub/GitLab), `plug_jira` (Jira/Linear), `plug_slack` (Slack/Discord/Teams), `plug_tavily` (Tavily/Firecrawl), `plug_gdrive`, `plug_calendar`, `plug_knowledge_graph`.
- **13 BYOK Providers**: `openai`, `google`, `anthropic`, `huggingface`, `xai`, `deepseek`, `groq`, `openrouter`, `mistral`, `together`, `cohere`, `perplexity`, `custom`.
- Secrets are encrypted with AES-256-GCM (`encrypt_key` / `decrypt_key`) and mirrored across Redis and disk vault files (`backend/data/.byok_vault.json`, `backend/data/.plugins_vault.json`).

### 6.5 Code Sandbox & Code Review (`api/code.py`, `api/code_review.py`)
- **Sandbox (`/api/v1/code/execute`)**: Runs in a `TemporaryDirectory` with a stripped subprocess environment (`_sanitized_sandbox_env` removes DB/Redis/API secrets) and 15–20s timeouts; SQL runs against an isolated `:memory:` SQLite DB pre-seeded with a sample `users` table. Controlled by `ENABLE_HOST_CODE_SANDBOX`.
- **Code Review (`/api/v1/code-review/*`)**: Combines regex/heuristic security rules (hardcoded secrets, MD5/SHA1, SQLi, OS command injection, bare `except`, `eval`/`exec`, blocking calls in `async def`, XSS, resource leaks) with semantic LLM analysis (`analyze_code_with_llm`), plus live repo/PR/branch auditing for GitHub, GitLab, Bitbucket, and Azure DevOps.

---

## 7. Database Schema (`backend/app/models/all_models.py`)

22 SQLAlchemy ORM tables:
- **Identity & Auth**: `users`, `user_sessions`, `connected_oauth_accounts`, `developer_api_keys`
- **Providers & Keys**: `ai_providers`, `model_registry`, `encrypted_api_keys`
- **Billing & Governance**: `subscription_plans`, `user_subscriptions`, `credit_accounts` (enforces `CHECK (balance >= 0)`), `credit_ledger_entries`, `audit_logs`
- **Chat & Media**: `conversations`, `messages`, `generated_images`, `plugin_registry`
- **Prompt Studio**: `prompt_projects`, `prompt_versions`, `prompt_test_cases`, `prompt_test_runs`, `prompt_test_results`
- **Presentations**: `presentation_decks`

---

## 8. Backend API Surface (`backend/app/main.py` & `backend/app/api/`)

| Prefix | Router File | Key Endpoints |
| :--- | :--- | :--- |
| *(root)* | `main.py` | `GET /api/v1/health`, `GET /api/v1/gateway/status`, `GET /api/v1/models`, `GET /api/v1/credits/balance` |
| `/api/v1/auth` | `auth.py` | `POST /signup`, `POST /login`, `POST /logout` |
| `/api/v1` | `sync.py` | `GET /sync`, `POST /credits/deduct`, `POST /images`, `GET /images` |
| `/api/v1/chat` | `chat.py` | `POST /stream` (SSE), `POST /hitl-resume` (SSE) |
| `/v1` & `/api/v1/openai` | `openai_compat.py` | `GET /models`, `POST /chat/completions` (OpenAI SDK compatible) |
| `/api/v1/byok-keys` | `byok_keys.py` | `GET /providers`, `GET ""`, `POST ""`, `POST /{id}/test`, `POST /{id}/toggle`, `DELETE /{id}` |
| `/api/v1/developer-keys` | `developer_keys.py` | `GET ""`, `POST ""`, `DELETE /{id}` |
| `/api/v1/documents` | `documents.py` | `GET /rag-status`, `GET /list`, `POST /upload`, `POST /sync-wiki`, `POST /query`, `DELETE /{document_name}` |
| `/api/v1/knowledge-base` | `knowledge_base.py` | `GET /status`, `GET /list`, `GET /graph`, `POST /save`, `POST /index-document`, `POST /query`, `DELETE /node/{id}`, `DELETE /scope` |
| `/api/v1/code` | `code.py` | `POST /execute` |
| `/api/v1/code-review` | `code_review.py` | `POST /analyze`, `POST /fetch-pr`, `POST /fetch-file`, `POST /list-branches`, `POST /list-repos`, `POST /compare-branch`, `POST /list-branch-files`, `POST /audit-branch` |
| `/api/v1/prompts` | `prompt_studio.py` | Projects, versions, promotion, test cases, batch `/run-eval`, `/finetune`, `/enhance` |
| `/api/v1/workflows` | `workflows.py` | `POST /generate-from-text` |
| `/api/v1/langflow` | `langflow_proxy.py` | `GET /health`, `GET /flows`, `POST /deduct-credits`, `POST /run` |
| `/api/v1/presentation` | `presentation_studio.py` | `GET /status`, `POST /sync-model`, `POST /deduct-tokens`, `GET /health` |
| `/api/v1/plugins` | `plugins.py` | `GET ""`, `POST /plug_image/models`, `POST /{id}/configure`, `POST /{id}/toggle`, `POST /{id}/disconnect`, `POST /actions/create-issue`, `POST /actions/notify-slack` |
| `/api/v1/admin` | `admin.py` | `GET /overview`, `GET /users`, `POST /users/{id}/grant-credits`, `POST /users/{id}/toggle-status`, `GET /audit-logs`, `PATCH /models/{id}` |

> **Note**: `AI-Application/server.ts` also implements a lightweight standalone Express + Vite server (default port `3000`) with in-memory session/credit stores and `/api/v1/search`, `/api/v1/chat/stream`, `/api/v1/credits/*`, `/api/v1/sessions/*` routes for standalone Node-only runs.

---

## 9. Configuration, Local Setup & Deployment

### Key Environment Variables (`backend/app/core/config.py` & `backend/.env.example`)
- **Core Persistence**: `DATABASE_URL` (`postgresql+asyncpg://...`), `REDIS_URL` (optional; falls back to in-memory store).
- **Security**: `SECRET_KEY`, `ENCRYPTION_MASTER_KEY` (auto-generated into `backend/data/.runtime_secrets.json` if omitted in dev), `INTERNAL_SERVICE_SECRET`, `TRUST_PROXY_HEADERS`, `ALLOW_PRIVATE_ENDPOINTS`, `ENABLE_HOST_CODE_SANDBOX`.
- **LLM & Search Providers**: `OLLAMA_BASE_URL` (default `http://localhost:11434`), `OLLAMA_NODES`, `VLLM_NODES`, `VLLM_MODEL`, `VLLM_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `TAVILY_API_KEY`, `SERPER_API_KEY`.
- **Frontend (`AI-Application/.env*`)**: `VITE_API_URL` (defaults to `http://localhost:8000` on localhost, else `https://workflowsaura-app.onrender.com`), `VITE_LANGFLOW_URL`.

### Local Run Commands
1. **FastAPI Backend (`:8000`)**:
   ```powershell
   cd AI-Application\backend
   python -m uvicorn app.main:app --reload --port 8000
   ```
   *(Or run `docker-compose up -d` in `AI-Application/backend` for Backend + Postgres 16 + Redis 7 + Ollama.)*
2. **Frontend SPA (`:5174`)**:
   ```powershell
   cd AI-Application
   npm run dev -- --port 5174
   ```
3. **Optional Sibling Microservices & Local Model**:
   - **Ollama Custom Model**: `.\create_auraai_model.ps1` (creates `auraai` from `Modelfile_AuraAi`).
   - **LangFlow**: `.\start_langflow.ps1` (backend `:7860`) + `npx vite --port 3001` in `langflow\src\frontend` (note: `WorkflowBuilderView.tsx` / `nginx.conf` also reference `:3000` locally or `VITE_LANGFLOW_URL`).
   - **Presenton**: Backend on `:5001`, Next.js UI on `:3001` (used by `PresentationStudioView.tsx`).

### Automated Tests (`AI-Application/backend/tests/`)
- `test_api.py`: Verifies AES-256-GCM key encryption/decryption, API key masking, and non-negative credit math.
- `test_gateway_layers.py`: Unit and integration tests covering `GuardrailEngine`, `StreamingOutputGuardrail`, `SlidingWindowRateLimiter`, `LLMLoadBalancer`, SSRF `validate_external_url`, `byok_store`, `plugin_store`, and `vector_rag` (FAISS indexing, hybrid retrieval, reranking, HITL triggers, validation).
