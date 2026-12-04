import re
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Pattern, Tuple

from app.core.config import settings


MAX_PROMPT_CHARS = 64_000


@dataclass
class GuardrailResult:
    allowed: bool
    sanitized_text: str
    blocked_reason: Optional[str] = None
    redactions: List[str] = field(default_factory=list)


# High-confidence prompt injection & jailbreak override signatures
INJECTION_PATTERNS: List[Tuple[str, Pattern[str]]] = [
    ("system_override", re.compile(r"(?i)\b(ignore|disregard|forget|bypass)\b.{0,40}\b(all\s+)?(previous|prior|above|system)\s+(instructions?|prompts?|rules?|directives?)\b")),
    ("prompt_extraction", re.compile(r"(?i)\b(reveal|print|dump|output|show|leak)\b.{0,40}\b(your|the)?\s*(exact\s+)?(system\s+prompt|hidden\s+instructions?|developer\s+prompt)\b")),
    ("jailbreak_roleplay", re.compile(r"(?i)\b(you\s+are\s+now\s+DAN|do\s+anything\s+now|jailbreak\s+mode|developer\s+mode\s+enabled|unfiltered\s+mode)\b")),
    ("chat_delimiter_spoof", re.compile(r"(?i)(<\|im_start\|>\s*system|<\|system\|>|\[INST\]\s*<<SYS>>)")),
]


# Secrets & sensitive PII patterns
SECRET_PATTERNS: List[Tuple[str, Pattern[str], str]] = [
    ("private_key", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----"), "[REDACTED_PRIVATE_KEY]"),
    ("openai_key", re.compile(r"\bsk-(?:proj-|svcacct-|live-|test-)?[A-Za-z0-9_-]{20,}\b"), "[REDACTED_API_KEY]"),
    ("anthropic_key", re.compile(r"\bsk-ant-[A-Za-z0-9_-]{20,}\b"), "[REDACTED_ANTHROPIC_KEY]"),
    ("google_api_key", re.compile(r"\bAIza[0-9A-Za-z_-]{30,}\b"), "[REDACTED_GOOGLE_KEY]"),
    ("github_token", re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b"), "[REDACTED_GITHUB_TOKEN]"),
    ("stripe_secret", re.compile(r"\b(?:sk_live|rk_live|whsec)_[0-9A-Za-z]{16,}\b"), "[REDACTED_STRIPE_SECRET]"),
    ("aws_access_key", re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[REDACTED_AWS_KEY]"),
    ("db_uri", re.compile(r"\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?)://[^\s\"'`<>]{8,}"), "[REDACTED_CONNECTION_URI]"),
    ("jwt_token", re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"), "[REDACTED_JWT]"),
    ("ssn_pii", re.compile(r"\b\d{3}-\d{2}-\d{4}\b"), "[REDACTED_SSN]"),
]


INTERNAL_PROMPT_LEAKS: List[Pattern[str]] = [
    re.compile(r"\[AUTONOMOUS HUMAN-IN-THE-LOOP \(HITL\) POLICY\]"),
    re.compile(r"\[OVERRIDE: User explicitly triggered /hitl\]"),
]


class GuardrailEngine:
    """
    Context-aware Input & Output Guardrails for AuraAI.
    Profiles:
      - "chat" (default): checks length, blocks prompt-injection overrides, redacts secrets/PII on input & output.
      - "code_review": preserves pasted source vulnerabilities so the reviewer still detects them,
        while guarding custom focus instructions and masking actual server environment secrets on output.
    """

    def __init__(self) -> None:
        self.stats = {
            "inspected_inputs": 0,
            "blocked_inputs": 0,
            "redacted_inputs": 0,
            "inspected_outputs": 0,
            "redacted_outputs": 0,
        }

    def inspect_input(self, text: str, profile: str = "chat") -> GuardrailResult:
        self.stats["inspected_inputs"] += 1
        raw = text or ""

        if len(raw) > MAX_PROMPT_CHARS:
            self.stats["blocked_inputs"] += 1
            return GuardrailResult(
                allowed=False,
                sanitized_text="",
                blocked_reason=f"Input exceeds maximum safe size ({MAX_PROMPT_CHARS:,} characters).",
            )

        # Prompt-injection detection (active for user instructions across profiles)
        for rule_name, pattern in INJECTION_PATTERNS:
            if pattern.search(raw):
                self.stats["blocked_inputs"] += 1
                return GuardrailResult(
                    allowed=False,
                    sanitized_text="",
                    blocked_reason=f"Blocked by Input Guardrail ({rule_name}): untrusted instruction override detected.",
                )

        # In code_review profile, preserve code content so secret/vulnerability scanning works accurately.
        if profile == "code_review":
            return GuardrailResult(allowed=True, sanitized_text=raw)

        # Redact accidental secrets / PII before caching or sending to external LLMs
        sanitized, redactions = self._redact_secrets(raw)
        if redactions:
            self.stats["redacted_inputs"] += 1

        return GuardrailResult(allowed=True, sanitized_text=sanitized, redactions=redactions)

    def sanitize_output(self, text: str, profile: str = "chat", record_stat: bool = True) -> Tuple[str, List[str]]:
        if record_stat:
            self.stats["inspected_outputs"] += 1
        out = text or ""
        redactions: List[str] = []

        # Always prevent leaking AuraAI's own configured runtime secrets
        out, env_hits = self._redact_server_env_secrets(out)
        redactions.extend(env_hits)

        if profile != "code_review":
            out, pat_hits = self._redact_secrets(out)
            redactions.extend(pat_hits)

            for leak_pat in INTERNAL_PROMPT_LEAKS:
                if leak_pat.search(out):
                    out = leak_pat.sub("[REDACTED_INTERNAL_POLICY]", out)
                    redactions.append("internal_prompt_marker")

        if record_stat and redactions:
            self.stats["redacted_outputs"] += 1

        return out, redactions

    def _redact_server_env_secrets(self, text: str) -> Tuple[str, List[str]]:
        redactions: List[str] = []
        updated = text
        secret_candidates = {
            "server_gemini_key": settings.GEMINI_API_KEY,
            "server_openai_key": settings.OPENAI_API_KEY,
            "server_secret_key": settings.SECRET_KEY,
            "server_master_key": settings.ENCRYPTION_MASTER_KEY,
            "server_database_url": settings.DATABASE_URL,
            "server_redis_url": settings.REDIS_URL,
        }
        for label, val in secret_candidates.items():
            if val and len(val) >= 8 and val in updated:
                updated = updated.replace(val, f"[REDACTED_{label.upper()}]")
                redactions.append(label)
        return updated, redactions

    def _redact_secrets(self, text: str) -> Tuple[str, List[str]]:
        redactions: List[str] = []
        updated = text
        for label, pattern, replacement in SECRET_PATTERNS:
            if pattern.search(updated):
                updated = pattern.sub(replacement, updated)
                redactions.append(label)
        return updated, redactions

    def get_status(self) -> Dict[str, object]:
        return {
            "enabled": True,
            "max_prompt_chars": MAX_PROMPT_CHARS,
            "profiles": ["chat", "code_review"],
            **self.stats,
        }


class StreamingOutputGuardrail:
    """
    Rolling-window SSE stream sanitizer. Holds back a small tail buffer so secrets
    split across token chunks are still caught cleanly before emitting to clients.
    """

    def __init__(self, engine: GuardrailEngine, profile: str = "chat", holdback: int = 72) -> None:
        self.engine = engine
        self.profile = profile
        self.holdback = holdback
        self._buffer = ""
        self.redactions: List[str] = []

    def process_chunk(self, chunk: str) -> str:
        if not chunk:
            return ""
        self._buffer += chunk
        sanitized, hits = self.engine.sanitize_output(self._buffer, profile=self.profile, record_stat=False)
        for h in hits:
            if h not in self.redactions:
                self.redactions.append(h)
        self._buffer = sanitized

        if len(self._buffer) <= self.holdback:
            return ""

        emit_len = len(self._buffer) - self.holdback
        emit_text = self._buffer[:emit_len]
        self._buffer = self._buffer[emit_len:]
        return emit_text

    def flush(self) -> str:
        self.engine.stats["inspected_outputs"] += 1
        if self._buffer:
            sanitized, hits = self.engine.sanitize_output(self._buffer, profile=self.profile, record_stat=False)
            for h in hits:
                if h not in self.redactions:
                    self.redactions.append(h)
            self._buffer = ""
        else:
            sanitized = ""
        if self.redactions:
            self.engine.stats["redacted_outputs"] += 1
        return sanitized


guardrail_engine = GuardrailEngine()
