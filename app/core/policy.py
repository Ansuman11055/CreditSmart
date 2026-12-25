"""The one approval policy, shared by every endpoint.

Scores are relative, not probabilities. The cut-offs fit the trained model, whose
test scores run from 0.25 to 0.71; review them whenever the model is retrained.
"""

from typing import Literal

APPROVE_BELOW = 0.40
REJECT_FROM = 0.50


def risk_tier(score: float) -> Literal["LOW", "MEDIUM", "HIGH"]:
    """LOW is approved, MEDIUM is reviewed, HIGH is rejected."""
    if score < APPROVE_BELOW:
        return "LOW"
    if score < REJECT_FROM:
        return "MEDIUM"
    return "HIGH"


def confidence_level(score: float) -> Literal["HIGH", "MEDIUM", "LOW"]:
    """How far the score is from the 0.5 midpoint."""
    if score < 0.2 or score > 0.8:
        return "HIGH"
    if 0.4 <= score <= 0.6:
        return "LOW"
    return "MEDIUM"
