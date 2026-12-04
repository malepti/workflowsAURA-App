# LangFlow Microservice: Publishing & Server Deployment Plan

> Status: **Planned for later implementation**

## 1. Current Local Behavior vs. Server Deployment

Right now, LangFlow runs locally:
- Startup script: `start_langflow.ps1` binds LangFlow to `127.0.0.1:7860`.
- AuraAI backend proxy: `AI-Application/backend/app/api/langflow_proxy.py` hardcodes `LANGFLOW_SERVICE_URL = "http://localhost:7860"`.
- AuraAI frontend studio: `AI-Application/src/components/views/WorkflowBuilderView.tsx` falls back to `http://localhost:3000` locally or `https://workflows-aura-lang-flow.vercel.app` when `VITE_LANGFLOW_URL` is not set.

Because LangFlow already exposes per-flow runtime endpoints in `langflow/src/backend/base/langflow/api/v1/endpoints.py`:
- `POST /api/v1/run/{flow_id_or_name}` (`simplified_run_flow`) — sync / streaming execution
- `POST /api/v1/webhook/{flow_id_or_name}` (`webhook_run_flow`) — async webhook trigger

Once hosted on a public server with a domain (for example behind Nginx/Caddy or Docker Compose), created workflows can run as live URLs callable from external apps, websites, SDKs, or shareable pages.

---

## 2. Changes Required Before Deploying Publicly

1. **Configurable `LANGFLOW_SERVICE_URL` (Remove Hardcoded `localhost:7860`)**
   - Add `LANGFLOW_SERVICE_URL` and `LANGFLOW_API_KEY` settings in `AI-Application/backend/app/core/config.py`.
   - Read `settings.LANGFLOW_SERVICE_URL` in `AI-Application/backend/app/api/langflow_proxy.py` (e.g., `http://langflow:7860` on Docker internal network or your internal backend URL).

2. **Persistent Shared PostgreSQL Database for LangFlow**
   - Configure `LANGFLOW_DATABASE_URL` in server `.env` pointing to PostgreSQL so saved user flows (`flow_id`) persist across container restarts and deployments (instead of local SQLite).

3. **Forward `x-api-key` & Expose a Published Flow Runner on AuraAI**
   - LangFlow's `POST /api/v1/run/{flow_id_or_name}` requires `x-api-key` (`api_key_security`).
   - Add a `published_flows` registry (storing `flow_id`, `owner_user_id`, `is_public`, `title`, `created_at`) and a public AuraAI gateway endpoint (e.g., `POST /api/v1/flows/live/{flow_id}`) that:
     1. Authenticates external callers with an AuraAI Developer Key (`sk-aura-...`) or public share token.
     2. Checks rate limits, guardrails, and user credits.
     3. Forwards the request over the private server network to `LANGFLOW_SERVICE_URL/api/v1/run/{flow_id}` with the server/user LangFlow `x-api-key`.
     4. Deducts credits and returns/streams the response.

4. **Frontend `VITE_LANGFLOW_URL` & "Publish / Copy Live URL" Modal**
   - Set `VITE_LANGFLOW_URL` in production build `.env` to point `WorkflowBuilderView.tsx` to your deployed LangFlow UI (or `/langflow` reverse-proxy path) and configure iframe/CORS headers cleanly for your production domain.
   - Add a **Publish Flow** button in `WorkflowBuilderView.tsx` to copy the **Live API URL**, **Webhook URL**, **Shareable Chat Link**, and **cURL / Python / JS snippets**.

5. **Reverse Proxy & Security Checklist for Production**
   - Keep port `7860` private behind Nginx/Docker network (expose only HTTPS `443`).
   - Set `AUTO_LOGIN=false` on LangFlow in multi-user production and configure explicit `CORS` allowed origins + rotating secrets.
