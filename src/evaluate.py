"""Measure the trained model and save what the website shows.

Training calls this. To measure the saved model again without retraining:

    python -m src.evaluate
"""

import json
from pathlib import Path

import joblib
import numpy as np
import shap
from sklearn.metrics import average_precision_score, roc_auc_score, roc_curve

from app.core.policy import APPROVE_BELOW, REJECT_FROM
from src.core.feature_schema import FEATURE_NAMES
from src.models.model_registry import get_registry

CANDIDATES = ["logistic_regression", "gradient_boosting", "random_forest"]
SOURCES = FEATURE_NAMES + ["debt_to_income_ratio"]


def auc_interval(y, score, rounds=500, seed=42):
    """95% bootstrap interval: how far ROC-AUC moves on another sample of loans."""
    rng = np.random.default_rng(seed)
    picks = (rng.integers(0, len(y), len(y)) for _ in range(rounds))
    values = [roc_auc_score(y[i], score[i]) for i in picks]
    return [round(float(v), 3) for v in np.percentile(values, [2.5, 97.5])]


def default_rate_by_tenth(y, score):
    """Observed default rate in ten equal groups, safest scores first."""
    return [round(float(y[group].mean()), 4) for group in np.array_split(np.argsort(score, kind="stable"), 10)]


def policy_outcomes(y, score):
    """How many loans each decision covers, and how many of them defaulted."""
    groups = {
        "approve": score < APPROVE_BELOW,
        "review": (score >= APPROVE_BELOW) & (score < REJECT_FROM),
        "reject": score >= REJECT_FROM,
    }
    return {
        name: {
            "loans": int(chosen.sum()),
            "default_rate": round(float(y[chosen].mean()), 4) if chosen.any() else None,
        }
        for name, chosen in groups.items()
    }


def score_counts(y, score):
    """Repaid and defaulted loans at each tenth of a point, so the site can draw every test loan."""
    tenths = np.floor(np.round(score * 1000, 6)).astype(int)
    first, size = int(tenths.min()), int(tenths.max() - tenths.min()) + 1
    return {
        "first": first,
        "repaid": np.bincount(tenths[y == 0] - first, minlength=size).tolist(),
        "defaulted": np.bincount(tenths[y == 1] - first, minlength=size).tolist(),
    }


def roc_points(y, score, points=60):
    false_alarms, caught, _ = roc_curve(y, score)
    at = np.linspace(0, 1, points)
    return [[round(float(x), 4), round(float(v), 4)] for x, v in zip(at, np.interp(at, false_alarms, caught))]


def feature_influence(explainer, X, sample=300, seed=42):
    """Mean absolute SHAP value per input, as a share of the total."""
    rows = X.sample(min(sample, len(X)), random_state=seed)
    values = np.asarray(explainer.shap_values(rows))
    values = values[:, :, 1] if values.ndim == 3 else values
    totals = dict.fromkeys(SOURCES, 0.0)
    for source in totals:
        columns = [i for i, name in enumerate(X.columns) if name == source or name.startswith(source + "_")]
        # one-hot columns are parts of one input, so add them before taking the size
        totals[source] = float(np.abs(values[:, columns].sum(axis=1)).mean())
    whole = sum(totals.values())
    return {name: round(v / whole, 4) for name, v in sorted(totals.items(), key=lambda item: -item[1])}


def compare_candidates(X_train, y_train, X_val, y_val):
    """Every candidate learns from the same rows and is ranked on the same validation loans."""
    registry = get_registry()
    results = []
    for name in CANDIDATES:
        score = registry.get_model(name).fit(X_train, y_train).predict_proba(X_val)[:, 1]
        results.append({
            "model": name,
            "roc_auc": round(float(roc_auc_score(y_val, score)), 4),
            "interval": auc_interval(y_val, score),
        })
    return results


def write_evaluation(model, model_name, splits, metrics, models_dir="models"):
    X_train, y_train, X_val, y_val, X_test, y_test = splits
    score = model.predict_proba(X_test)[:, 1]
    explainer = joblib.load(Path(models_dir) / "shap_explainer.joblib")["explainer"]
    report = {
        "model": model_name,
        "loans": {"train": len(y_train), "validation": len(y_val), "test": len(y_test)},
        "inputs": len(SOURCES),
        "default_rate": round(float(y_test.mean()), 4),
        "roc_auc": round(float(roc_auc_score(y_test, score)), 4),
        "roc_auc_interval": auc_interval(y_test, score),
        "pr_auc": round(float(average_precision_score(y_test, score)), 4),
        "recall": round(float(metrics["recall"]), 4),
        "precision": round(float(metrics["precision"]), 4),
        "threshold": round(float(metrics["threshold"]), 2),
        "cut_offs": {"approve_below": APPROVE_BELOW, "reject_from": REJECT_FROM},
        "policy": policy_outcomes(y_test, score),
        "default_rate_by_tenth": default_rate_by_tenth(y_test, score),
        "score_counts": score_counts(np.asarray(y_test), score),
        "roc": roc_points(y_test, score),
        "candidates": compare_candidates(X_train, y_train, X_val, y_val),
        "influence": feature_influence(explainer, X_test),
    }
    path = Path(models_dir) / "evaluation.json"
    path.write_text(json.dumps(report, indent=1) + "\n", encoding="utf-8")
    return report


if __name__ == "__main__":
    from src.train import CreditRiskTrainer

    trainer = CreditRiskTrainer()
    splits = trainer.load_and_preprocess_data()
    saved = joblib.load("models/model.joblib")
    result = write_evaluation(saved["model"], saved["model_name"], splits, saved["metrics"])
    print(json.dumps({k: v for k, v in result.items() if k not in ("roc", "score_counts")}, indent=1))
