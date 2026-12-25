"""Trust & Explainability Layer for ML predictions.

Phase 4A: SHAP-based feature importance with human-readable explanations.

This module provides interpretable explanations for credit risk predictions
by computing SHAP (SHapley Additive exPlanations) values and converting them
into clear, actionable insights.

Features:
- Safe SHAP explainer loading with fallback
- Single-prediction SHAP value computation
- Top risk contributors (positive impact)
- Top protective factors (negative impact)
- Normalized percentage-based contributions
- Clean feature name mapping (no encoded columns)
"""

import numpy as np
from typing import Dict, List, Optional, Tuple, Any
import structlog

from app.schemas.request import CreditRiskRequest

logger = structlog.get_logger(__name__)


class ExplainabilityEngine:
    """SHAP-based explainability engine for credit risk predictions.
    
    This engine loads a pre-trained SHAP explainer and provides
    human-readable explanations for individual predictions.
    """
    
    def __init__(self):
        """Initialize explainability engine."""
        # Feature name mapping (encoded -> human-readable)
        self.feature_name_map = {
            "annual_income": "Annual Income",
            "monthly_debt": "Monthly Debt",
            "credit_score": "Credit Score",
            "loan_amount": "Loan Amount",
            "loan_term_months": "Loan Term",
            "employment_length_years": "Employment Length",
            "number_of_open_accounts": "Open Accounts",
            "delinquencies_2y": "Recent Delinquencies",
            "inquiries_6m": "Credit Inquiries",
            "debt_to_income_ratio": "Debt-to-Income Ratio",
            # One-hot encoded features
            "home_ownership_MORTGAGE": "Home Ownership: Mortgage",
            "home_ownership_OWN": "Home Ownership: Own",
            "home_ownership_RENT": "Home Ownership: Rent",
            "home_ownership_OTHER": "Home Ownership: Other",
            "home_ownership": "Home Ownership",
            "purpose": "Loan Purpose",
            "purpose_car": "Purpose: Car Purchase",
            "purpose_credit_card": "Purpose: Credit Card",
            "purpose_debt_consolidation": "Purpose: Debt Consolidation",
            "purpose_home_improvement": "Purpose: Home Improvement",
            "purpose_major_purchase": "Purpose: Major Purchase",
            "purpose_medical": "Purpose: Medical",
            "purpose_moving": "Purpose: Moving",
            "purpose_other": "Purpose: Other",
            "purpose_small_business": "Purpose: Small Business",
            "purpose_vacation": "Purpose: Vacation",
        }
        

    def _get_human_readable_name(self, feature_name: str) -> str:
        """Convert encoded feature name to human-readable format.
        
        Args:
            feature_name: Raw feature name (may be one-hot encoded)
            
        Returns:
            Human-readable feature name
        """
        return self.feature_name_map.get(feature_name, feature_name.replace("_", " ").title())
    
    def explain_prediction(
        self,
        request: CreditRiskRequest,
        prediction_probability: float,
        top_n: int = 5
    ) -> Dict[str, Any]:
        """Generate SHAP-based explanation for a single prediction.
        
        Args:
            request: Credit risk request (same as prediction input)
            prediction_probability: Predicted probability from model
            top_n: Number of top features to return (default: 5)
            
        Returns:
            Dictionary with prediction and explanations:
            {
                "prediction": {
                    "probability": float,
                    "risk_label": "LOW | MEDIUM | HIGH"
                },
                "explanations": {
                    "top_risk_factors": [...],
                    "top_protective_factors": [...]
                },
                "model_confidence": "HIGH | MEDIUM | LOW"
            }
        """
        from app.ml.model import get_model
        
        try:
            ml_engine = get_model().ml_engine
            explained = ml_engine.explain(request) if ml_engine else None
            if explained is None:
                logger.warning("shap_not_available", message="Returning basic explanation")
                return self._fallback_explanation(request, prediction_probability)
            shap_values_array, feature_names, base_value = explained
            
            # Compute feature contributions with names
            contributions = []
            for feature_name, shap_val in zip(feature_names, shap_values_array):
                contributions.append({
                    "feature": self._get_human_readable_name(feature_name),
                    "raw_feature": feature_name,
                    "impact": float(shap_val),
                    "abs_impact": abs(float(shap_val))
                })
            
            # Sort by absolute impact
            contributions.sort(key=lambda x: x["abs_impact"], reverse=True)
            
            # Separate positive (risk-increasing) and negative (protective)
            risk_factors = [c for c in contributions if c["impact"] > 0][:top_n]
            protective_factors = [c for c in contributions if c["impact"] < 0][:top_n]
            
            # Normalize to percentages (relative to total absolute impact)
            total_impact = sum(c["abs_impact"] for c in contributions)
            
            for factor in risk_factors:
                factor["impact_percentage"] = (factor["abs_impact"] / total_impact * 100) if total_impact > 0 else 0
                factor["direction"] = "increase"
                del factor["abs_impact"]
                del factor["raw_feature"]
            
            for factor in protective_factors:
                factor["impact_percentage"] = (factor["abs_impact"] / total_impact * 100) if total_impact > 0 else 0
                factor["direction"] = "decrease"
                # Keep impact negative for protective factors
                del factor["abs_impact"]
                del factor["raw_feature"]
            
            # Determine risk label
            if prediction_probability < 0.3:
                risk_label = "LOW"
            elif prediction_probability < 0.7:
                risk_label = "MEDIUM"
            else:
                risk_label = "HIGH"
            
            # Determine model confidence based on SHAP value spread
            shap_std = np.std([c["impact"] for c in contributions])
            if shap_std > 0.1:
                confidence = "HIGH"
            elif shap_std > 0.05:
                confidence = "MEDIUM"
            else:
                confidence = "LOW"
            
            logger.info(
                "shap_explanation_computed",
                risk_factors_count=len(risk_factors),
                protective_factors_count=len(protective_factors),
                confidence=confidence
            )
            
            return {
                "prediction": {
                    "probability": round(prediction_probability, 4),
                    "risk_label": risk_label
                },
                "explanations": {
                    "top_risk_factors": risk_factors,
                    "top_protective_factors": protective_factors
                },
                "model_confidence": confidence,
                "base_value": round(float(base_value), 4)
            }
            
        except Exception as e:
            logger.error(
                "shap_computation_failed",
                error=str(e),
                exception_type=type(e).__name__
            )
            return self._fallback_explanation(request, prediction_probability)
    
    def _fallback_explanation(
        self,
        request: CreditRiskRequest,
        prediction_probability: float
    ) -> Dict[str, Any]:
        """Generate rule-based explanation when SHAP is unavailable.
        
        Args:
            request: Credit risk request
            prediction_probability: Predicted probability
            
        Returns:
            Basic explanation based on heuristics
        """
        # Determine risk label
        if prediction_probability < 0.3:
            risk_label = "LOW"
        elif prediction_probability < 0.7:
            risk_label = "MEDIUM"
        else:
            risk_label = "HIGH"
        
        # Simple heuristic factors
        risk_factors = []
        protective_factors = []
        
        # Credit score analysis
        if request.credit_score < 650:
            risk_factors.append({
                "feature": "Credit Score",
                "impact": 0.15,
                "impact_percentage": 25.0,
                "direction": "increase"
            })
        elif request.credit_score > 750:
            protective_factors.append({
                "feature": "Credit Score",
                "impact": -0.15,
                "impact_percentage": 25.0,
                "direction": "decrease"
            })
        
        # DTI analysis
        dti = request.compute_dti()
        if dti > 40:
            risk_factors.append({
                "feature": "Debt-to-Income Ratio",
                "impact": 0.12,
                "impact_percentage": 20.0,
                "direction": "increase"
            })
        elif dti < 25:
            protective_factors.append({
                "feature": "Debt-to-Income Ratio",
                "impact": -0.12,
                "impact_percentage": 20.0,
                "direction": "decrease"
            })
        
        # Delinquencies
        if request.delinquencies_2y > 0:
            risk_factors.append({
                "feature": "Recent Delinquencies",
                "impact": 0.10,
                "impact_percentage": 18.0,
                "direction": "increase"
            })
        
        # Employment stability
        if request.employment_length_years > 5:
            protective_factors.append({
                "feature": "Employment Length",
                "impact": -0.08,
                "impact_percentage": 15.0,
                "direction": "decrease"
            })
        
        return {
            "prediction": {
                "probability": round(prediction_probability, 4),
                "risk_label": risk_label
            },
            "explanations": {
                "top_risk_factors": risk_factors[:5],
                "top_protective_factors": protective_factors[:5]
            },
            "model_confidence": "MEDIUM",
            "base_value": 0.5,
            "note": "SHAP explainer unavailable. Using heuristic explanations."
        }


# Global singleton instance
_explainability_engine: Optional[ExplainabilityEngine] = None


def get_explainability_engine() -> ExplainabilityEngine:
    """Get global explainability engine instance.
    
    Returns:
        Singleton ExplainabilityEngine instance
    """
    global _explainability_engine
    
    if _explainability_engine is None:
        _explainability_engine = ExplainabilityEngine()
    
    return _explainability_engine
