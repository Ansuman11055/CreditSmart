"""Tests for /api/v1/system/info and /api/v1/health."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_system_info_reports_the_trained_model():
    response = client.get("/api/v1/system/info")
    assert response.status_code == 200
    data = response.json()
    assert {"service_name", "api_version", "model", "artifacts", "startup"} <= set(data)
    assert data["model"]["engine"] == "ml"
    assert all(data["artifacts"].values())


def test_health_reports_model_loaded():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["model_loaded"] is True
