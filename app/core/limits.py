"""Keep one visitor from using up a small server: caps on request size and rate."""

import ipaddress
import os
import time
from collections import Counter

from fastapi import Request
from fastapi.responses import JSONResponse

from app.core.error_handlers import create_error_response_with_metadata

MAX_BODY_BYTES = 16 * 1024  # an applicant is about 300 bytes
POSTS_PER_MINUTE = 30


def visitor(request: Request) -> str:
    """The address to count against. IPv6 users own a whole /64, so count that as one."""
    address = request.client.host if request.client else ""
    # Render's edge (Cloudflare) sets this itself. Anywhere else a visitor could fake it.
    if os.getenv("RENDER"):
        address = request.headers.get("cf-connecting-ip", address)
    try:
        if ipaddress.ip_address(address).version == 6:
            return str(ipaddress.ip_network((address, 64), strict=False))
    except ValueError:
        pass
    return address


class RequestLimits:
    # shortcut: counts live in this process, move them to a shared store if it ever runs on several servers

    def __init__(self, app):
        self.app = app
        self.minute = 0
        self.counts = Counter()

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)
        request = Request(scope)

        now = time.time()
        if int(now // 60) != self.minute:
            self.minute = int(now // 60)
            self.counts.clear()
        who = visitor(request)
        self.counts[who] += 1
        if self.counts[who] > POSTS_PER_MINUTE:
            refusal = refuse(request, 429, "RATE_LIMITED", "Too many requests. Try again in a minute.")
            refusal.headers["Retry-After"] = str(60 - int(now % 60))
            return await refusal(scope, receive, send)

        # Count the bytes that arrive, since the Content-Length header can be missing
        body, more = b"", True
        while more:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body += message.get("body", b"")
            more = message.get("more_body", False)
            if len(body) > MAX_BODY_BYTES:
                return await refuse(request, 413, "REQUEST_TOO_LARGE", "The request is too large.")(scope, receive, send)

        pending = [{"type": "http.request", "body": body, "more_body": False}]

        async def replay():
            return pending.pop() if pending else await receive()

        await self.app(scope, replay, send)


def refuse(request: Request, status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(create_error_response_with_metadata(code, message, request), status_code=status)
