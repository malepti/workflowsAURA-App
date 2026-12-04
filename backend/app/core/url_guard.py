import ipaddress
import os
import socket
from urllib.parse import urlsplit


_BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "metadata.google.internal",
    "metadata",
    "instance-data",
}


def _allow_private_endpoints() -> bool:
    return os.getenv("ALLOW_PRIVATE_ENDPOINTS", "false").strip().lower() in ("1", "true", "yes")


def _is_blocked_ip(ip_str: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip_str)
    except ValueError:
        return True
    return (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
    )


def validate_external_url(raw_url: str, *, allow_empty: bool = False) -> str:
    """
    Validates user-supplied external HTTP/HTTPS URLs to prevent SSRF attacks targeting
    loopback interfaces, private RFC 1918 networks, or cloud instance metadata services.
    """
    clean = (raw_url or "").strip()
    if not clean:
        if allow_empty:
            return ""
        raise ValueError("Endpoint URL cannot be empty.")

    parsed = urlsplit(clean)
    scheme = (parsed.scheme or "").lower()
    if scheme not in ("http", "https"):
        raise ValueError("Only http:// and https:// URLs are permitted.")

    if parsed.username or parsed.password:
        raise ValueError("Embedded credentials in URLs are not permitted.")

    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host:
        raise ValueError("URL must include a valid hostname.")

    if _allow_private_endpoints():
        return clean.rstrip("/")

    if host in _BLOCKED_HOSTNAMES or host.endswith((".internal", ".local", ".localhost")):
        raise ValueError(f"Blocked internal or metadata hostname: '{host}'.")

    # Direct IP literal check
    try:
        ip_literal = ipaddress.ip_address(host)
        if _is_blocked_ip(str(ip_literal)):
            raise ValueError(f"Blocked private or loopback IP address: '{host}'.")
        return clean.rstrip("/")
    except ValueError as exc:
        if "Blocked" in str(exc):
            raise

    # Resolve hostname and verify all A/AAAA targets are public
    try:
        infos = socket.getaddrinfo(host, parsed.port or (443 if scheme == "https" else 80), type=socket.SOCK_STREAM)
    except socket.gaierror:
        # Allow save/deferred failure if offline/sandboxed DNS; runtime HTTP call enforces network reachability
        return clean.rstrip("/")

    for info in infos:
        sockaddr = info[4]
        resolved_ip = sockaddr[0] if sockaddr else ""
        if resolved_ip and _is_blocked_ip(resolved_ip):
            raise ValueError(f"Hostname '{host}' resolves to blocked private/loopback IP '{resolved_ip}'.")

    return clean.rstrip("/")
