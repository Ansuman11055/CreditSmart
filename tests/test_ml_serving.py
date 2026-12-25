"""The committed model must serve real predictions, not the rule-based fallback."""

import logging
import math

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.ml.ml_inference import RAW_FEATURES, MLInferenceEngine
from app.schemas.request import CreditRiskRequest

APPLICANT = {
    "annual_income": 75000, "monthly_debt": 1200, "credit_score": 720, "loan_amount": 25000,
    "loan_term_months": 60, "employment_length_years": 5, "home_ownership": "MORTGAGE",
    "purpose": "debt_consolidation", "number_of_open_accounts": 8, "delinquencies_2y": 0,
    "inquiries_6m": 1,
}
RISKY = {**APPLICANT, "annual_income": 30000, "monthly_debt": 1500, "credit_score": 560,
         "home_ownership": "RENT", "delinquencies_2y": 3, "inquiries_6m": 5}
SAFE = {**APPLICANT, "annual_income": 180000, "monthly_debt": 300, "credit_score": 800,
        "loan_amount": 5000, "loan_term_months": 36, "inquiries_6m": 0}

client = TestClient(app)


@pytest.fixture(scope="module")
def engine():
    return MLInferenceEngine()


# DEBUG matters: logging calls that only break when enabled once triggered the fallback.
@pytest.mark.parametrize("level", [logging.DEBUG, logging.INFO, logging.WARNING])
def test_predict_uses_trained_model(level):
    root = logging.getLogger()
    previous = root.level
    root.setLevel(level)
    try:
        data = client.post("/api/v1/predict/legacy", json=APPLICANT).json()
    finally:
        root.setLevel(previous)
    assert data["model_version"] == "ml_v1.0.0"


def test_key_factors_cover_every_input_and_sum_to_100():
    factors = client.post("/api/v1/predict/legacy", json=APPLICANT).json()["key_factors"]
    assert set(factors) == set(RAW_FEATURES)
    shares = [f["risk_contribution"] for f in factors.values()]
    assert shares == sorted(shares, reverse=True)
    assert sum(shares) == pytest.approx(100, abs=1)


@pytest.mark.parametrize("applicant", [APPLICANT, RISKY, SAFE])
def test_shap_values_add_up_to_the_score(engine, applicant):
    request = CreditRiskRequest(**applicant)
    values, _, base = engine.explain(request)
    assert base + values.sum() == pytest.approx(engine.predict(request)[1], abs=1e-3)


def test_explain_endpoint_uses_shap_not_heuristics():
    body = client.post("/api/v1/explain", json=APPLICANT).json()
    assert body["note"] is None
    assert body["explanations"]["top_risk_factors"]


def test_risk_analysis_depends_on_the_applicant():
    def analyse(a):
        return client.post("/api/v1/risk-analysis", json={
            "annualIncome": a["annual_income"], "monthlyDebt": a["monthly_debt"],
            "creditScore": a["credit_score"], "loanAmount": a["loan_amount"],
            "employmentYears": a["employment_length_years"],
        }).json()

    risky, safe = analyse(RISKY), analyse(SAFE)
    assert safe["score"] > risky["score"]
    assert safe["factors"] != risky["factors"]


def test_safe_applicant_is_approved_and_risky_one_rejected():
    def action(a):
        return client.post("/api/v1/predict/legacy", json=a).json()["recommended_action"]

    assert (action(SAFE), action(RISKY)) == ("APPROVE", "REJECT")


@pytest.mark.parametrize("applicant", [APPLICANT, RISKY, SAFE])
def test_every_endpoint_applies_the_same_policy(applicant):
    def post(path):
        return client.post(f"/api/v1/{path}", json=applicant).json()

    expected = post("predict/legacy")["recommended_action"]
    assert post("decision")["decision"]["decision"] == expected
    assert post("advice")["decision"]["decision"] == expected


def test_explanation_is_computed_once_per_request(engine):
    fresh = CreditRiskRequest(**{**APPLICANT, "loan_amount": 12345})
    before = engine._explain_row.cache_info().misses
    engine.explain(fresh)
    engine.explain(fresh)
    assert engine._explain_row.cache_info().misses == before + 1


def test_mismatched_preprocessor_is_rejected_at_load(engine, monkeypatch):
    model = engine.model
    monkeypatch.setitem(model.__dict__, "n_features_in_", 99)
    monkeypatch.setattr(
        "app.ml.ml_inference.joblib.load",
        lambda path: {"model": model, "pipeline": engine.preprocessor,
                      "feature_names": engine.feature_names, "schema_version": "1.0.0"},
    )
    with pytest.raises(RuntimeError, match="Retrain"):
        MLInferenceEngine()


@pytest.mark.parametrize("prediction, probability", [
    (math.nan, 0.5), (1, math.nan), (math.inf, 0.5), (1, math.inf), (2, 0.5), (1, 1.5), (0, -0.1),
])
def test_invalid_model_output_is_rejected(engine, prediction, probability):
    with pytest.raises(RuntimeError):
        engine._validate_prediction_outputs(prediction, probability)


@pytest.mark.parametrize("prediction, probability", [(0, 0.25), (1, 0.85), (0, 0.0), (1, 1.0)])
def test_valid_model_output_is_accepted(engine, prediction, probability):
    engine._validate_prediction_outputs(prediction, probability)
