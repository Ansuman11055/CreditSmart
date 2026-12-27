"""One visitor cannot use up the server, and the page can read why it was refused."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core import limits
from app.main import PAGE_POLICY, app

ORIGIN = {"Origin": "http://localhost:3000"}
URL = "/api/v1/predict"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(limits, "POSTS_PER_MINUTE", 2)
    monkeypatch.setattr(limits.time, "time", lambda: client_time[0])
    client_time[0] += 60  # a fresh minute for each test
    return TestClient(app)


client_time = [6_000_000_000.0]


def statuses(client, headers):
    return [client.post(URL, json={}, headers=h).status_code for h in headers]


def test_rate_limit_refuses_then_resets(client):
    assert statuses(client, [{}, {}, {}]) == [422, 422, 429]
    refused = client.post(URL, json={}, headers=ORIGIN)
    assert refused.json()["error_code"] == "RATE_LIMITED"
    assert refused.headers["retry-after"] == "60"
    assert refused.headers["access-control-allow-origin"] == ORIGIN["Origin"]
    assert client.get("/api/v1/health").status_code == 200
    client_time[0] += 60
    assert statuses(client, [{}]) == [422]


def test_faking_an_address_does_not_help(client):
    fakes = [{"X-Forwarded-For": f"1.1.1.{i}", "CF-Connecting-IP": f"1.1.1.{i}"} for i in range(3)]
    assert statuses(client, fakes) == [422, 422, 429]


def test_visitors_are_counted_apart_on_render(client, monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    same_ipv6_home = [{"CF-Connecting-IP": f"2001:db8:0:1::{i}"} for i in range(1, 4)]
    assert statuses(client, same_ipv6_home) == [422, 422, 429]
    assert statuses(client, [{"CF-Connecting-IP": "203.0.113.9"}]) == [422]


@pytest.mark.parametrize("stream", [False, True])
def test_large_requests_are_refused(client, stream):
    size = limits.MAX_BODY_BYTES + 1
    body = (b"x" * 1000 for _ in range(size // 1000 + 1)) if stream else b"x" * size
    refused = client.post(URL, content=body, headers=ORIGIN)
    assert refused.status_code == 413
    assert refused.headers["access-control-allow-origin"] == ORIGIN["Origin"]


def test_batch_scoring_is_gone(client):
    assert client.post("/api/v1/predict/batch", json=[]).status_code in (404, 405)


def test_security_headers(client):
    headers = client.get("/api/v1/health").headers
    vercel = json.loads((Path(__file__).parent.parent / "vercel.json").read_text(encoding="utf-8"))
    values = {h["key"]: h["value"] for h in vercel["headers"][0]["headers"]}
    assert values.pop("Content-Security-Policy").startswith(PAGE_POLICY)
    assert values == {name: headers[name] for name in values}
