"""What a live deployment relies on: the API serving the built website."""

import re
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import app, serve_website

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture
def site(tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "app.js").write_text("js")
    (tmp_path / "index.html").write_text("the site")
    target = FastAPI()
    serve_website(target, tmp_path)
    return TestClient(target)


@pytest.mark.parametrize("path", ["/", "/dashboard", "/no/such/page"])
def test_page_addresses_load_the_site(site, path):
    assert site.get(path).text == "the site"


def test_assets_are_served_and_unknown_api_paths_stay_404(site):
    assert site.get("/assets/app.js").text == "js"
    assert site.get("/assets/missing.js").status_code == 404
    assert site.get("/api/v1/missing").status_code == 404


def test_files_outside_the_site_are_not_served(site):
    assert site.get("/assets/%2e%2e/%2e%2e/secret").status_code == 404
    assert site.get("/..%2f..%2fsecret").text == "the site"


def test_example_settings_file_loads():
    assert Settings(_env_file=ROOT / ".env.example").CORS_ORIGINS == ["http://localhost:3000"]


@pytest.mark.parametrize("value, origins", [
    ("https://a.netlify.app/", ["https://a.netlify.app"]),
    ("https://a.netlify.app, https://b.com", ["https://a.netlify.app", "https://b.com"]),
    ('["https://a.netlify.app"]', ["https://a.netlify.app"]),
])
def test_allowed_sites_can_be_pasted_in(monkeypatch, value, origins):
    monkeypatch.setenv("CORS_ORIGINS", value)
    assert Settings(_env_file=None).CORS_ORIGINS == origins


def test_render_settings_match_the_app():
    blueprint = (ROOT / "render.yaml").read_text(encoding="utf-8")
    assert re.search(r"healthCheckPath: (\S+)", blueprint)[1] in app.openapi()["paths"]
    assert set(re.findall(r"- key: (\w+)", blueprint)) <= set(Settings.model_fields)


def test_container_ignores_faked_visitor_addresses():
    # By default uvicorn takes the address from a header any visitor can send
    assert "--no-proxy-headers" in (ROOT / "Dockerfile").read_text(encoding="utf-8")
