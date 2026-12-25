import json
from pathlib import Path

import numpy as np

from app.core.policy import APPROVE_BELOW, REJECT_FROM
from src.evaluate import auc_interval, default_rate_by_tenth, policy_outcomes

Y = np.array([0] * 80 + [1] * 20)
SCORE = np.linspace(0.3, 0.6, 100)


def test_perfect_ranking():
    assert default_rate_by_tenth(Y, SCORE) == [0] * 8 + [1, 1]
    assert auc_interval(Y, SCORE, rounds=20) == [1, 1]


def test_policy_outcomes_cover_every_loan():
    outcomes = policy_outcomes(Y, SCORE)
    assert sum(group["loans"] for group in outcomes.values()) == 100
    assert outcomes["approve"]["default_rate"] == 0


def test_published_results_match_the_saved_model():
    import joblib

    models = Path(__file__).resolve().parent.parent / "models"
    report = json.loads((models / "evaluation.json").read_text(encoding="utf-8"))
    metrics = joblib.load(models / "model.joblib")["metrics"]
    assert abs(report["roc_auc"] - metrics["roc_auc"]) < 1e-3
    assert report["cut_offs"] == {"approve_below": APPROVE_BELOW, "reject_from": REJECT_FROM}
