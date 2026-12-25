"""Tests for Decision Policy Engine.

Phase 4B: Decision Engine Testing

Test Coverage:
- Risk tier assessment correctness
- Decision mapping logic
- Override rule application
- Risk escalation based on explanations
- Human-readable reason generation
- Deterministic behavior
- Edge cases and boundary conditions
"""

import pytest
from app.services.decision_engine import (
    DecisionPolicyEngine,
    PolicyThresholds,
    CreditDecision
)


# ═══════════════════════════════════════════════════════════════════════
# FIXTURES
# ═══════════════════════════════════════════════════════════════════════

@pytest.fixture
def engine():
    """Create fresh decision engine for each test."""
    return DecisionPolicyEngine()


@pytest.fixture
def mock_explanations_low_risk():
    """Mock explanations for low risk case."""
    return {
        "top_risk_factors": [
            {"feature": "Monthly Debt", "impact": 0.05, "impact_percentage": 10.0, "direction": "increase"}
        ],
        "top_protective_factors": [
            {"feature": "Credit Score", "impact": -0.15, "impact_percentage": 30.0, "direction": "decrease"},
            {"feature": "Annual Income", "impact": -0.12, "impact_percentage": 25.0, "direction": "decrease"}
        ]
    }


@pytest.fixture
def mock_explanations_high_risk():
    """Mock explanations for high risk case with strong negative factors."""
    return {
        "top_risk_factors": [
            {"feature": "Recent Delinquencies", "impact": 0.20, "impact_percentage": 25.0, "direction": "increase"},
            {"feature": "Debt-to-Income Ratio", "impact": 0.18, "impact_percentage": 22.0, "direction": "increase"},
            {"feature": "Credit Inquiries", "impact": 0.15, "impact_percentage": 18.0, "direction": "increase"}
        ],
        "top_protective_factors": []
    }


@pytest.fixture
def mock_explanations_empty():
    """Mock empty explanations."""
    return {
        "top_risk_factors": [],
        "top_protective_factors": []
    }


# ═══════════════════════════════════════════════════════════════════════
# TEST: SHARED CUT-OFFS
# ═══════════════════════════════════════════════════════════════════════

@pytest.mark.parametrize("score, tier, expected", [
    (0.10, "LOW", "APPROVE"),
    (0.399, "LOW", "APPROVE"),
    (0.40, "MEDIUM", "REVIEW"),
    (0.499, "MEDIUM", "REVIEW"),
    (0.50, "HIGH", "REJECT"),
    (0.99, "HIGH", "REJECT"),
])
def test_cut_offs(engine, mock_explanations_low_risk, score, tier, expected):
    decision = engine.make_decision(score, "MEDIUM", mock_explanations_low_risk)
    assert (decision.risk_tier, decision.decision) == (tier, expected)


# ═══════════════════════════════════════════════════════════════════════
# TEST: OVERRIDE RULES
# ═══════════════════════════════════════════════════════════════════════

@pytest.mark.parametrize("base", ["APPROVE", "REJECT"])
@pytest.mark.parametrize("explanations", [None, {"top_risk_factors": [], "top_protective_factors": []}])
def test_unexplained_decision_goes_to_review(engine, base, explanations):
    decision, override, reason = engine._apply_overrides(base, explanations)
    assert (decision, override) == ("REVIEW", True)
    assert "explanation" in reason.lower()


@pytest.mark.parametrize("base", ["APPROVE", "REJECT"])
def test_explained_decision_stands(engine, base, mock_explanations_low_risk):
    assert engine._apply_overrides(base, mock_explanations_low_risk) == (base, False, None)


def test_only_protective_factors_still_counts_as_explained(engine):
    explanations = {"top_risk_factors": [], "top_protective_factors": [{"feature": "Credit Score"}]}
    assert engine._apply_overrides("APPROVE", explanations) == ("APPROVE", False, None)


# ═══════════════════════════════════════════════════════════════════════
# TEST: END-TO-END DECISION FLOW
# ═══════════════════════════════════════════════════════════════════════

def test_e2e_approve_low_risk(engine, mock_explanations_low_risk):
    """Test end-to-end APPROVE decision for low risk."""
    decision = engine.make_decision(
        probability_of_default=0.20,
        model_confidence="HIGH",
        explanation_summary=mock_explanations_low_risk
    )
    
    assert decision.decision == "APPROVE"
    assert decision.risk_tier == "LOW"
    assert decision.confidence == "HIGH"
    assert decision.override_applied is False
    assert "low" in decision.decision_reason.lower()


def test_e2e_review_medium_risk(engine):
    """Test end-to-end REVIEW decision for medium risk."""
    decision = engine.make_decision(
        probability_of_default=0.45,
        model_confidence="MEDIUM",
        explanation_summary={"top_risk_factors": [{"feature": "Debt", "impact": 0.10, "impact_percentage": 12.0}], "top_protective_factors": []}
    )
    
    assert decision.decision == "REVIEW"
    assert decision.risk_tier == "MEDIUM"
    assert decision.confidence == "MEDIUM"


def test_e2e_reject_high_risk(engine, mock_explanations_high_risk):
    """Test end-to-end REJECT decision for high risk."""
    decision = engine.make_decision(
        probability_of_default=0.80,
        model_confidence="HIGH",
        explanation_summary=mock_explanations_high_risk
    )
    
    assert decision.decision == "REJECT"
    assert decision.risk_tier == "HIGH"
    assert decision.confidence == "HIGH"
    assert "high" in decision.decision_reason.lower()


def test_e2e_review_override_missing_explanations(engine):
    """Test REVIEW due to missing explanations override."""
    decision = engine.make_decision(
        probability_of_default=0.20,
        model_confidence="HIGH",
        explanation_summary=None
    )
    
    assert decision.decision == "REVIEW"
    assert decision.override_applied is True
    assert "explanation" in decision.override_reason.lower()


# ═══════════════════════════════════════════════════════════════════════
# TEST: DECISION REASON GENERATION
# ═══════════════════════════════════════════════════════════════════════

def test_decision_reason_no_ml_jargon(engine, mock_explanations_low_risk):
    """Test decision reasons have no ML jargon."""
    decision = engine.make_decision(
        probability_of_default=0.20,
        model_confidence="HIGH",
        explanation_summary=mock_explanations_low_risk
    )
    
    reason = decision.decision_reason.lower()
    
    # Should NOT contain ML terms
    assert "shap" not in reason
    assert "logit" not in reason
    assert "probability" not in reason
    assert "feature importance" not in reason


def test_decision_reason_professional(engine, mock_explanations_low_risk):
    """Test decision reasons are professional and clear."""
    decision = engine.make_decision(
        probability_of_default=0.20,
        model_confidence="HIGH",
        explanation_summary=mock_explanations_low_risk
    )
    
    reason = decision.decision_reason
    
    # Should be non-empty and professional
    assert len(reason) > 20
    assert reason[0].isupper()  # Starts with capital
    assert "." in reason  # Contains proper punctuation


def test_recommended_action_exists(engine, mock_explanations_low_risk):
    """Test recommended action is always generated."""
    decision = engine.make_decision(
        probability_of_default=0.20,
        model_confidence="HIGH",
        explanation_summary=mock_explanations_low_risk
    )
    
    assert decision.recommended_action
    assert len(decision.recommended_action) > 10


# ═══════════════════════════════════════════════════════════════════════
# TEST: DETERMINISM
# ═══════════════════════════════════════════════════════════════════════

def test_deterministic_decisions(engine, mock_explanations_low_risk):
    """Test same inputs produce same outputs."""
    decision1 = engine.make_decision(
        probability_of_default=0.25,
        model_confidence="HIGH",
        explanation_summary=mock_explanations_low_risk
    )
    
    decision2 = engine.make_decision(
        probability_of_default=0.25,
        model_confidence="HIGH",
        explanation_summary=mock_explanations_low_risk
    )
    
    assert decision1.decision == decision2.decision
    assert decision1.risk_tier == decision2.risk_tier
    assert decision1.confidence == decision2.confidence
    assert decision1.override_applied == decision2.override_applied


# ═══════════════════════════════════════════════════════════════════════
# TEST: EDGE CASES
# ═══════════════════════════════════════════════════════════════════════

def test_edge_case_zero_probability(engine, mock_explanations_low_risk):
    """Test handling of 0.0 probability."""
    decision = engine.make_decision(
        probability_of_default=0.0,
        model_confidence="HIGH",
        explanation_summary=mock_explanations_low_risk
    )
    
    assert decision.decision == "APPROVE"
    assert decision.risk_tier == "LOW"


def test_edge_case_one_probability(engine, mock_explanations_high_risk):
    """Test handling of 1.0 probability."""
    decision = engine.make_decision(
        probability_of_default=1.0,
        model_confidence="HIGH",
        explanation_summary=mock_explanations_high_risk
    )
    
    assert decision.decision == "REJECT"
    assert decision.risk_tier == "HIGH"


def test_edge_case_exact_threshold_values(engine):
    """Test exact threshold boundary values."""
    thresholds = PolicyThresholds()
    
    # Exactly at LOW threshold
    decision = engine.make_decision(
        probability_of_default=thresholds.LOW_RISK_THRESHOLD,
        model_confidence="HIGH",
        explanation_summary={"top_risk_factors": [], "top_protective_factors": []}
    )
    assert decision.risk_tier == "MEDIUM"
    
    # Exactly at MEDIUM threshold
    decision = engine.make_decision(
        probability_of_default=thresholds.MEDIUM_RISK_THRESHOLD,
        model_confidence="HIGH",
        explanation_summary={"top_risk_factors": [], "top_protective_factors": []}
    )
    assert decision.risk_tier == "HIGH"
