"""The one approval policy, shared by every endpoint.

Scores are relative, not probabilities. The cut-offs were chosen on the validation loans:
below 0.45 about half as many default as on average, from 0.55 about 1.7 times as many.
Review them whenever the model is retrained.
"""

from typing import Literal

APPROVE_BELOW = 0.45
REJECT_FROM = 0.55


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
