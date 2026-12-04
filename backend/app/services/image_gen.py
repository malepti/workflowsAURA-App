import base64
import io
import re
from typing import Any, Dict, List, Optional, Tuple

import httpx

from app.core.url_guard import validate_external_url

hf_async_client_cls: Any = None
try:
    from huggingface_hub import AsyncInferenceClient as _HFAsyncInferenceClient
    hf_async_client_cls = _HFAsyncInferenceClient
except ImportError:
    hf_async_client_cls = None


IMAGE_MODEL_HINTS = (
    "flux",
    "image",
    "imagen",
    "dall-e",
    "gpt-image",
    "stable-diffusion",
    "sdxl",
    "sd3",
    "riverflow",
    "ideogram",
    "recraft",
    "playground",
    "seedream",
)


def _normalize_base(url: str, default_url: str) -> str:
    clean = (url or "").strip().rstrip("/")
    chosen = clean or default_url
    return validate_external_url(chosen) if chosen else ""


async def _http_request_with_ipv4_fallback(
    method: str,
    url: str,
    timeout_sec: float = 90.0,
    **kwargs: Any,
) -> httpx.Response:
    """
    Executes an async HTTP request and retries once binding IPv4 (0.0.0.0) if dual-stack
    connection fails with ConnectError ('All connection attempts failed' on Windows/IPv6).
    """
    try:
        async with httpx.AsyncClient(timeout=timeout_sec) as client:
            return await client.request(method, url, **kwargs)
    except httpx.ConnectError as first_err:
        try:
            transport = httpx.AsyncHTTPTransport(local_address="0.0.0.0", retries=1)
            async with httpx.AsyncClient(timeout=timeout_sec, transport=transport) as v4_client:
                return await v4_client.request(method, url, **kwargs)
        except httpx.ConnectError as v4_err:
            raise RuntimeError(
                f"Cannot reach host ({v4_err or first_err}). Verify internet/DNS/firewall access and endpoint URL."
            ) from v4_err


async def fetch_image_models_for_key(
    provider: str,
    api_key: str,
    endpoint_url: str = "",
) -> Tuple[bool, str, List[Dict[str, str]]]:
    """
    Validates the user's API key against the selected provider and dynamically
    discovers all text-to-image models accessible with that key.
    Returns: (ok, message, [{"id": str, "name": str}])
    """
    prov = (provider or "openrouter").strip().lower()
    key = (api_key or "").strip()

    if not key and prov != "custom":
        return False, "API Key is required to validate and fetch available models.", []

    try:
        if prov == "openrouter":
            base = _normalize_base(endpoint_url, "https://openrouter.ai/api/v1")
            key_resp = await _http_request_with_ipv4_fallback(
                "GET",
                f"{base}/key",
                timeout_sec=12.0,
                headers={"Authorization": f"Bearer {key}"},
            )
            if key_resp.status_code in (401, 403):
                return False, f"OpenRouter rejected API key (HTTP {key_resp.status_code}).", []
            if key_resp.status_code != 200:
                auth_probe = await _http_request_with_ipv4_fallback(
                    "GET",
                    f"{base}/auth/key",
                    timeout_sec=12.0,
                    headers={"Authorization": f"Bearer {key}"},
                )
                if auth_probe.status_code in (401, 403):
                    return False, f"OpenRouter rejected API key (HTTP {auth_probe.status_code}).", []

            models_resp = await _http_request_with_ipv4_fallback(
                "GET",
                f"{base}/models",
                timeout_sec=15.0,
                headers={"Authorization": f"Bearer {key}"},
            )
            if models_resp.status_code != 200:
                return False, f"OpenRouter /models returned HTTP {models_resp.status_code}.", []

            raw_models = models_resp.json().get("data", [])
            discovered: List[Dict[str, str]] = []
            for m in raw_models:
                mid = str(m.get("id") or "")
                if not mid:
                    continue
                arch = m.get("architecture") or {}
                out_mods = [str(x).lower() for x in (arch.get("output_modalities") or [])]
                modality = str(arch.get("modality") or "").lower()
                is_img = (
                    "image" in out_mods
                    or "->image" in modality
                    or "+image" in modality.split("->")[-1]
                    or any(h in mid.lower() for h in ("flux", "riverflow", "seedream", "gpt-5-image", "gemini-2.5-flash-image", "gemini-3-pro-image"))
                )
                if is_img:
                    discovered.append({"id": mid, "name": str(m.get("name") or mid)})

            # Put dedicated image models first and meta-routers (openrouter/auto*) at the end
            discovered.sort(key=lambda item: (1 if item["id"].startswith("openrouter/auto") else 0, item["name"].lower()))
            if not discovered:
                return True, "OpenRouter key verified, but no image-output models matched in catalog.", []
            return True, f"OpenRouter key verified! Found {len(discovered)} image-capable models.", discovered

        async with httpx.AsyncClient(timeout=12.0) as client:

            if prov == "openai":
                base = _normalize_base(endpoint_url, "https://api.openai.com/v1")
                resp = await client.get(
                    f"{base}/models",
                    headers={"Authorization": f"Bearer {key}"},
                )
                if resp.status_code != 200:
                    return False, f"OpenAI returned HTTP {resp.status_code}: {resp.text[:160]}", []
                rows = resp.json().get("data", [])
                discovered = [
                    {"id": str(r["id"]), "name": str(r["id"])}
                    for r in rows
                    if r.get("id") and any(k in str(r["id"]).lower() for k in ("dall-e", "gpt-image"))
                ]
                discovered.sort(key=lambda x: x["id"])
                return True, f"OpenAI key verified ({len(discovered)} image models available).", discovered

            if prov == "gemini":
                base = _normalize_base(endpoint_url, "https://generativelanguage.googleapis.com/v1beta")
                resp = await client.get(f"{base}/models", params={"key": key})
                if resp.status_code != 200:
                    return False, f"Gemini returned HTTP {resp.status_code}: {resp.text[:160]}", []
                rows = resp.json().get("models", [])
                discovered = []
                for r in rows:
                    raw_name = str(r.get("name") or "")
                    mid = raw_name.split("/")[-1]
                    disp = str(r.get("displayName") or mid)
                    methods = [str(m).lower() for m in (r.get("supportedGenerationMethods") or [])]
                    if "imagen" in mid.lower() or "image" in mid.lower() or "predict" in methods:
                        discovered.append({"id": mid, "name": f"{disp} ({mid})"})
                discovered.sort(key=lambda x: x["name"].lower())
                return True, f"Gemini API key verified ({len(discovered)} image models found).", discovered

            if prov == "together":
                base = _normalize_base(endpoint_url, "https://api.together.xyz/v1")
                resp = await client.get(
                    f"{base}/models",
                    headers={"Authorization": f"Bearer {key}"},
                )
                if resp.status_code != 200:
                    return False, f"Together returned HTTP {resp.status_code}: {resp.text[:160]}", []
                rows = resp.json() if isinstance(resp.json(), list) else resp.json().get("data", [])
                discovered = [
                    {"id": str(r["id"]), "name": str(r.get("display_name") or r["id"])}
                    for r in rows
                    if isinstance(r, dict)
                    and r.get("id")
                    and (str(r.get("type") or "").lower() == "image" or any(h in str(r["id"]).lower() for h in IMAGE_MODEL_HINTS))
                ]
                discovered.sort(key=lambda x: x["name"].lower())
                return True, f"Together API key verified ({len(discovered)} image models found).", discovered

            if prov == "stability":
                base = _normalize_base(endpoint_url, "https://api.stability.ai")
                bal = await client.get(
                    f"{base}/v1/user/balance",
                    headers={"Authorization": f"Bearer {key}"},
                )
                if bal.status_code != 200:
                    return False, f"Stability AI returned HTTP {bal.status_code}: {bal.text[:160]}", []
                credits = bal.json().get("credits", "active")
                discovered = [
                    {"id": "ultra", "name": "Stable Image Ultra (v2beta)"},
                    {"id": "core", "name": "Stable Image Core (v2beta)"},
                    {"id": "sd3", "name": "Stable Diffusion 3 / 3.5 (v2beta)"},
                ]
                return True, f"Stability AI verified (credits: {credits}).", discovered

            if prov == "huggingface":
                who = await _http_request_with_ipv4_fallback(
                    "GET",
                    "https://huggingface.co/api/whoami-v2",
                    timeout_sec=12.0,
                    headers={"Authorization": f"Bearer {key}"},
                )
                if who.status_code != 200:
                    return False, f"Hugging Face token rejected (HTTP {who.status_code}).", []
                hf_models = await _http_request_with_ipv4_fallback(
                    "GET",
                    "https://huggingface.co/api/models",
                    timeout_sec=12.0,
                    params={"pipeline_tag": "text-to-image", "inference": "warm", "sort": "downloads", "limit": 35},
                    headers={"Authorization": f"Bearer {key}"},
                )
                discovered = []
                if hf_models.status_code == 200:
                    for item in hf_models.json():
                        mid = str(item.get("id") or "")
                        if mid and not any(skip in mid.lower() for skip in ("lora", "adapter", "nsfw")):
                            discovered.append({"id": mid, "name": mid})
                preferred = ("black-forest-labs/FLUX.1-schnell", "stabilityai/stable-diffusion-xl-base-1.0", "black-forest-labs/FLUX.1-dev")
                discovered.sort(key=lambda m: (0 if m["id"] in preferred else 1, preferred.index(m["id"]) if m["id"] in preferred else 99))
                return True, f"Hugging Face verified ({len(discovered)} base text-to-image models).", discovered

            if prov == "custom":
                base = _normalize_base(endpoint_url, "")
                if not base:
                    return False, "Endpoint URL is required for Custom provider.", []
                headers = {"Authorization": f"Bearer {key}"} if key else {}
                resp = await client.get(f"{base}/v1/models", headers=headers)
                if resp.status_code == 200:
                    rows = resp.json().get("data", [])
                    discovered = [{"id": str(r["id"]), "name": str(r["id"])} for r in rows if r.get("id")]
                    return True, f"Connected to custom endpoint ({len(discovered)} models).", discovered
                return True, "Custom endpoint saved.", []

    except Exception as exc:
        return False, f"Connection / model lookup failed: {exc}", []

    return False, f"Unsupported image provider: {provider}", []


def _extract_image_from_openrouter_msg(msg: Dict[str, Any]) -> Optional[str]:
    images = msg.get("images")
    if isinstance(images, list):
        for item in images:
            if isinstance(item, dict):
                url = (item.get("image_url") or {}).get("url") or item.get("url") or item.get("b64_json")
                if url:
                    return f"data:image/png;base64,{url}" if not str(url).startswith(("http", "data:")) else str(url)

    content = msg.get("content")
    if isinstance(content, list):
        for part in content:
            if isinstance(part, dict):
                if part.get("type") == "image_url":
                    url = (part.get("image_url") or {}).get("url")
                    if url:
                        return str(url)
                if part.get("inline_data"):
                    b64 = part["inline_data"].get("data", "")
                    mime = part["inline_data"].get("mime_type", "image/png")
                    if b64:
                        return f"data:{mime};base64,{b64}"

    if isinstance(content, str):
        md_match = re.search(r"!\[[^\]]*\]\(((?:https?://|data:image/)[^)]+)\)", content)
        if md_match:
            return md_match.group(1)
        data_match = re.search(r"(data:image/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+)", content)
        if data_match:
            return data_match.group(1)
        url_match = re.search(r"(https?://\S+\.(?:png|jpg|jpeg|webp)(?:\?\S*)?)", content, re.I)
        if url_match:
            return url_match.group(1)
    return None


async def generate_image_from_plugin(
    config: Dict[str, Any],
    prompt: str,
    aspect_ratio: str = "1:1",
) -> Dict[str, Any]:
    """
    Routes text-to-image generation cleanly to whichever provider & model
    the user configured under plug_image.
    """
    prov = (config.get("provider") or "openrouter").strip().lower()
    api_key = (config.get("apiKey") or "").strip()
    raw_endpoint = (config.get("endpointUrl") or "").strip().rstrip("/")
    endpoint_url = validate_external_url(raw_endpoint) if raw_endpoint else ""
    model_id = (config.get("collectionOrProject") or "").strip()

    if not api_key and prov != "custom":
        raise RuntimeError("Missing API Key for Image Generation plugin.")
    if not prompt.strip():
        raise ValueError("Image prompt cannot be empty.")

    if prov == "openrouter":
        base = endpoint_url or "https://openrouter.ai/api/v1"
        chosen_model = model_id or "google/gemini-2.5-flash-image"
        payload: Dict[str, Any] = {
            "model": chosen_model,
            "messages": [{"role": "user", "content": prompt}],
            "modalities": ["image", "text"],
        }
        if aspect_ratio and aspect_ratio != "1:1":
            payload["image_config"] = {"aspect_ratio": aspect_ratio}
        resp = await _http_request_with_ipv4_fallback(
            "POST",
            f"{base}/chat/completions",
            timeout_sec=90.0,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://auraai.local",
                "X-Title": "AuraAI Studio",
            },
            json=payload,
        )
        if resp.status_code != 200:
            raise RuntimeError(f"OpenRouter HTTP {resp.status_code}: {resp.text[:280]}")
        data = resp.json()
        msg = ((data.get("choices") or [{}])[0].get("message") or {})
        img_url = _extract_image_from_openrouter_msg(msg)
        if not img_url:
            raise RuntimeError(f"Model '{chosen_model}' did not return an image payload. Pick an image-output model in Plugins.")
        return {"imageUrl": img_url, "provider": "openrouter", "model": chosen_model}

    async with httpx.AsyncClient(timeout=90.0) as client:
        if prov in ("openai", "together", "custom"):
            default_base = "https://api.openai.com/v1" if prov == "openai" else "https://api.together.xyz/v1"
            base = endpoint_url or default_base
            if not base:
                raise RuntimeError("Custom provider requires an Endpoint URL.")
            default_model = "gpt-image-1" if prov == "openai" else "black-forest-labs/FLUX.1-schnell-Free"
            chosen_model = model_id or default_model
            headers = {"Content-Type": "application/json"}
            if api_key:
                headers["Authorization"] = f"Bearer {api_key}"

            gen_url = f"{base}/images/generations" if base.endswith("/v1") else f"{base}/v1/images/generations"
            req_json: Dict[str, Any] = {"model": chosen_model, "prompt": prompt, "n": 1}
            if prov == "together":
                req_json.update({"width": 1024, "height": 1024, "response_format": "b64_json"})
            else:
                req_json.update({"size": "1024x1024"})
                if "dall-e" in chosen_model:
                    req_json["response_format"] = "b64_json"

            resp = await client.post(gen_url, headers=headers, json=req_json)
            if resp.status_code != 200:
                raise RuntimeError(f"{prov.capitalize()} HTTP {resp.status_code}: {resp.text[:280]}")
            first = (resp.json().get("data") or [{}])[0]
            if first.get("b64_json"):
                return {
                    "imageUrl": f"data:image/png;base64,{first['b64_json']}",
                    "provider": prov,
                    "model": chosen_model,
                }
            if first.get("url"):
                return {"imageUrl": str(first["url"]), "provider": prov, "model": chosen_model}
            raise RuntimeError(f"{prov.capitalize()} returned an empty image payload.")

        if prov == "gemini":
            base = endpoint_url or "https://generativelanguage.googleapis.com/v1beta"
            chosen_model = model_id or "imagen-3.0-generate-002"
            if "imagen" in chosen_model.lower():
                resp = await client.post(
                    f"{base}/models/{chosen_model}:predict",
                    params={"key": api_key},
                    json={"instances": [{"prompt": prompt}], "parameters": {"sampleCount": 1}},
                )
                if resp.status_code != 200:
                    raise RuntimeError(f"Gemini Imagen HTTP {resp.status_code}: {resp.text[:280]}")
                preds = resp.json().get("predictions") or []
                b64 = (preds[0] or {}).get("bytesBase64Encoded") if preds else None
                if not b64:
                    raise RuntimeError("Gemini Imagen returned no image bytes.")
                return {"imageUrl": f"data:image/png;base64,{b64}", "provider": "gemini", "model": chosen_model}

            resp = await client.post(
                f"{base}/models/{chosen_model}:generateContent",
                params={"key": api_key},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseModalities": ["IMAGE", "TEXT"]},
                },
            )
            if resp.status_code != 200:
                raise RuntimeError(f"Gemini HTTP {resp.status_code}: {resp.text[:280]}")
            parts = (((resp.json().get("candidates") or [{}])[0].get("content") or {}).get("parts") or [])
            for p in parts:
                inline = p.get("inlineData") or p.get("inline_data")
                if isinstance(inline, dict) and inline.get("data"):
                    mime = inline.get("mimeType") or inline.get("mime_type") or "image/png"
                    return {"imageUrl": f"data:{mime};base64,{inline['data']}", "provider": "gemini", "model": chosen_model}
            raise RuntimeError(f"Gemini model '{chosen_model}' did not return image bytes.")

        if prov == "stability":
            base = endpoint_url or "https://api.stability.ai"
            chosen_model = (model_id or "core").lower()
            route = chosen_model if chosen_model in ("ultra", "core", "sd3") else "core"
            resp = await client.post(
                f"{base}/v2beta/stable-image/generate/{route}",
                headers={"Authorization": f"Bearer {api_key}", "Accept": "image/*"},
                files={"none": ("", "")},
                data={"prompt": prompt, "output_format": "png", "aspect_ratio": aspect_ratio or "1:1"},
            )
            if resp.status_code != 200:
                raise RuntimeError(f"Stability HTTP {resp.status_code}: {resp.text[:280]}")
            b64 = base64.b64encode(resp.content).decode("ascii")
            return {"imageUrl": f"data:image/png;base64,{b64}", "provider": "stability", "model": route}

        if prov == "huggingface":
            chosen_model = model_id or "black-forest-labs/FLUX.1-schnell"
            if hf_async_client_cls is not None:
                hf_client = hf_async_client_cls(provider="auto", api_key=api_key, timeout=90.0)
                pil_img = await hf_client.text_to_image(prompt, model=chosen_model)
                buf = io.BytesIO()
                pil_img.save(buf, format="PNG")
                b64 = base64.b64encode(buf.getvalue()).decode("ascii")
                return {"imageUrl": f"data:image/png;base64,{b64}", "provider": "huggingface", "model": chosen_model}

            resp = await _http_request_with_ipv4_fallback(
                "POST",
                f"https://router.huggingface.co/hf-inference/models/{chosen_model}",
                timeout_sec=90.0,
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json={"inputs": prompt},
            )
            if resp.status_code != 200:
                raise RuntimeError(f"Hugging Face HTTP {resp.status_code}: {resp.text[:280]}")
            ctype = resp.headers.get("content-type", "image/png").split(";")[0]
            b64 = base64.b64encode(resp.content).decode("ascii")
            return {"imageUrl": f"data:{ctype};base64,{b64}", "provider": "huggingface", "model": chosen_model}

    raise RuntimeError(f"Unsupported image generation provider: {prov}")
