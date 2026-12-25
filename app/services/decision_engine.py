"""Decision Policy Engine for Credit Risk Assessment.

Phase 4B: Business Logic Layer

This module converts ML predictions and SHAP explanations into actionable
credit decisions using industry-standard policy rules and safety overrides.

Core Principle:
    Prediction ≠ Decision
    ML informs decisions — policies CONTROL decisions.

Decision Flow:
    1. Assess risk tier based on probability of default (PD)
    2. Map the tier to a decision with the cut-offs in app/core/policy.py
    3. Send decisions without an explanation to manual review
    4. Generate human-readable reasons
    5. Return structured decision

This engine is:
- Auditable: All decisions logged with reasoning
- Safe: Never decides automatically without an explanation
- Explainable: Non-technical decision reasons
- Deterministic: Same inputs → same outputs
"""

from typing import List, Dict, Any, Literal, Optional
from pydantic import BaseModel, Field

from app.core.policy import APPROVE_BELOW, REJECT_FROM, risk_tier as assess_risk_tier
import structlog

logger = structlog.get_logger(__name__)


# ═══════════════════════════════════════════════════════════════════════
# POLICY CONFIGURATION
# ═══════════════════════════════════════════════════════════════════════

class PolicyThresholds:
    """Centralized policy thresholds for credit decisions.
    
    All threshold values are configured here to avoid magic numbers
    scattered across the codebase.
    """
    
    LOW_RISK_THRESHOLD: float = APPROVE_BELOW
    MEDIUM_RISK_THRESHOLD: float = REJECT_FROM


# ═══════════════════════════════════════════════════════════════════════
# DECISION SCHEMAS
# ═══════════════════════════════════════════════════════════════════════

class CreditDecision(BaseModel):
    """Structured credit decision output."""
    
    decision: Literal["APPROVE", "REVIEW", "REJECT"] = Field(
        description="Final credit decision"
    )
    
    risk_tier: Literal["LOW", "MEDIUM", "HIGH"] = Field(
        description="Assessed risk tier"
    )
    
    confidence: Literal["HIGH", "MEDIUM", "LOW"] = Field(
        description="Decision confidence level"
    )
    
    decision_reason: str = Field(
        description="Human-readable explanation (non-technical)"
    )
    
    recommended_action: str = Field(
        description="Suggested next steps for this decision"
    )
    
    probability_of_default: float = Field(
        description="Raw model prediction (for audit trail)",
        ge=0.0,
        le=1.0
    )
    
    override_applied: bool = Field(
        default=False,
        description="Whether policy override changed the decision"
    )
    
    override_reason: Optional[str] = Field(
        default=None,
        description="Reason for override (if applied)"
    )


# ═══════════════════════════════════════════════════════════════════════
# DECISION ENGINE
# ═══════════════════════════════════════════════════════════════════════

class DecisionPolicyEngine:
    """Industry-grade decision policy engine for credit risk.
    
    This engine applies business rules on top of ML predictions to produce
    final credit decisions suitable for real-world fintech/banking systems.
    
    Features:
    - Risk-based decision mapping
    - Manual review when explanations are missing
    - Human-readable reasons
    - Full audit trail
    """
    
    def __init__(self):
        """Initialize decision policy engine."""
        self.thresholds = PolicyThresholds()
    
    def make_decision(
        self,
        probability_of_default: float,
        model_confidence: Literal["HIGH", "MEDIUM", "LOW"],
        explanation_summary: Optional[Dict[str, Any]] = None
    ) -> CreditDecision:
        """Make credit decision based on ML prediction and explanations.
        
        Args:
            probability_of_default: Model's predicted PD (0.0-1.0)
            model_confidence: Model's confidence level
            explanation_summary: SHAP explanation with top factors
            
        Returns:
            CreditDecision with final decision and reasoning
        """
        logger.info(
            "decision_request",
            pd=probability_of_default,
            confidence=model_confidence,
            has_explanations=explanation_summary is not None
        )
        
        # STEP 1: Risk tier and base decision, from the shared cut-offs
        risk_tier = assess_risk_tier(probability_of_default)
        base_decision = {"LOW": "APPROVE", "MEDIUM": "REVIEW", "HIGH": "REJECT"}[risk_tier]
        
        # STEP 2: Apply mandatory overrides
        final_decision, override_applied, override_reason = self._apply_overrides(
            base_decision=base_decision,
            explanation_summary=explanation_summary
        )
        
        # STEP 3: Generate human-readable reason
        decision_reason = self._generate_decision_reason(
            decision=final_decision,
            risk_tier=risk_tier,
            probability_of_default=probability_of_default,
            model_confidence=model_confidence,
            explanation_summary=explanation_summary,
            override_applied=override_applied
        )
        
        # STEP 4: Generate recommended action
        recommended_action = self._generate_recommended_action(
            decision=final_decision,
            risk_tier=risk_tier,
            model_confidence=model_confidence
        )
        
        # Build final decision object
        credit_decision = CreditDecision(
            decision=final_decision,
            risk_tier=risk_tier,
            confidence=model_confidence,
            decision_reason=decision_reason,
            recommended_action=recommended_action,
            probability_of_default=probability_of_default,
            override_applied=override_applied,
            override_reason=override_reason
        )
        
        # Log decision for audit
        self._log_decision(credit_decision)
        
        return credit_decision
    
    def _apply_overrides(
        self,
        base_decision: Literal["APPROVE", "REVIEW", "REJECT"],
        explanation_summary: Optional[Dict[str, Any]]
    ) -> tuple[Literal["APPROVE", "REVIEW", "REJECT"], bool, Optional[str]]:
        """Send a decision that cannot be explained to manual review.
        
        Args:
            base_decision: Decision before overrides
            explanation_summary: SHAP explanations, or None if unavailable
            
        Returns:
            Tuple of (final_decision, override_applied, override_reason)
        """
        explained = explanation_summary and (
            explanation_summary.get("top_risk_factors")
            or explanation_summary.get("top_protective_factors")
        )
        if not explained and base_decision != "REVIEW":
            logger.warning("override_missing_explanations", base_decision=base_decision)
            return "REVIEW", True, "Explanations unavailable - manual review required"
        return base_decision, False, None
    
    def _generate_decision_reason(
        self,
        decision: Literal["APPROVE", "REVIEW", "REJECT"],
        risk_tier: Literal["LOW", "MEDIUM", "HIGH"],
        probability_of_default: float,
        model_confidence: Literal["HIGH", "MEDIUM", "LOW"],
        explanation_summary: Optional[Dict[str, Any]],
        override_applied: bool
    ) -> str:
        """Generate human-readable decision reason.
        
        Rules:
        - No ML jargon (SHAP, logits, probabilities)
        - Professional, non-technical language
        - Clear and actionable
        
        Args:
            decision: Final decision
            risk_tier: Risk tier
            probability_of_default: Raw PD
            model_confidence: Confidence level
            explanation_summary: SHAP data
            override_applied: Whether override changed decision
            
        Returns:
            Human-readable reason string
        """
        # Extract key risk factors if available
        top_factor = None
        if explanation_summary and explanation_summary.get("top_risk_factors"):
            factors = explanation_summary["top_risk_factors"]
            if factors:
                top_factor = factors[0].get("feature", "").lower()
        
        # Generate reason based on decision type
        if decision == "APPROVE":
            if risk_tier == "LOW":
                if top_factor:
                    return f"Low predicted default risk with stable financial profile. Application shows strong indicators across credit metrics."
                else:
                    return "Low predicted default risk with stable financial indicators."
            else:
                return "Approved with conditions. Financial profile meets minimum requirements but may require monitoring."
        
        elif decision == "REVIEW":
            if override_applied:
                return "Manual review required because this decision could not be explained automatically."
            
            if risk_tier == "MEDIUM":
                if top_factor and "debt" in top_factor:
                    return "Moderate risk detected due to elevated debt levels. Manual review recommended for assessment."
                elif top_factor and "credit" in top_factor:
                    return "Moderate risk indicated by credit utilization patterns. Manual review recommended."
                elif top_factor and "delinquenc" in top_factor:
                    return "Moderate risk due to payment history concerns. Manual review recommended."
                else:
                    return "Moderate risk profile requires manual assessment. Additional documentation may be needed."
            else:
                return "Application requires detailed manual review due to risk indicators."
        
        else:  # REJECT
            if risk_tier == "HIGH":
                if top_factor and "delinquenc" in top_factor:
                    return "High default probability driven by recent payment delinquencies. Application does not meet approval criteria."
                elif top_factor and "debt" in top_factor:
                    return "High default risk indicated by elevated debt-to-income ratio. Unable to approve at this time."
                elif top_factor and "credit" in top_factor:
                    return "High risk assessment based on credit profile. Application does not meet current lending standards."
                else:
                    return "High default probability based on financial risk assessment. Application does not meet approval criteria."
            else:
                return "Application does not meet minimum approval requirements at this time."
    
    def _generate_recommended_action(
        self,
        decision: Literal["APPROVE", "REVIEW", "REJECT"],
        risk_tier: Literal["LOW", "MEDIUM", "HIGH"],
        model_confidence: Literal["HIGH", "MEDIUM", "LOW"]
    ) -> str:
        """Generate recommended next action.
        
        Args:
            decision: Final decision
            risk_tier: Risk tier
            model_confidence: Confidence level
            
        Returns:
            Recommended action string
        """
        if decision == "APPROVE":
            return "Proceed with standard loan processing and documentation."
        
        elif decision == "REVIEW":
            if model_confidence == "LOW":
                return "Route to senior underwriter for detailed assessment. Request additional documentation."
            elif risk_tier == "MEDIUM":
                return "Route to underwriter for manual review. May require income verification or collateral assessment."
            else:
                return "Escalate to senior credit analyst for comprehensive risk evaluation."
        
        else:  # REJECT
            return "Issue decline notice with reason. Provide information on reapplication criteria and timeline."
    
    def _log_decision(self, decision: CreditDecision) -> None:
        """Log decision for audit trail.
        
        Special logging for REJECT decisions as required by governance.
        
        Args:
            decision: Final credit decision
        """
        log_data = {
            "decision": decision.decision,
            "risk_tier": decision.risk_tier,
            "confidence": decision.confidence,
            "probability_of_default": decision.probability_of_default,
            "override_applied": decision.override_applied
        }
        
        if decision.decision == "REJECT":
            # Enhanced logging for rejections (governance requirement)
            logger.warning(
                "credit_decision_reject",
                **log_data,
                decision_reason=decision.decision_reason,
                override_reason=decision.override_reason
            )
        else:
            logger.info(
                "credit_decision_made",
                **log_data
            )


# ═══════════════════════════════════════════════════════════════════════
# SINGLETON INSTANCE
# ═══════════════════════════════════════════════════════════════════════

_decision_engine: Optional[DecisionPolicyEngine] = None


def get_decision_engine() -> DecisionPolicyEngine:
    """Get global decision engine instance.
    
    Returns:
        Singleton DecisionPolicyEngine instance
    """
    global _decision_engine
    
    if _decision_engine is None:
        _decision_engine = DecisionPolicyEngine()
        logger.info("decision_engine_initialized")
    
    return _decision_engine
