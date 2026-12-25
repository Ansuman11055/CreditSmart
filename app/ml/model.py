"""ML model wrapper for credit risk prediction.

This module provides a unified interface for credit risk models,
whether rule-based, statistical, or deep learning.
"""

import logging
import time
from typing import Optional
from app.schemas.request import CreditRiskRequest
from app.schemas.response import CreditRiskResponse
from app.ml.inference import CreditRiskInferenceEngine
from app.ml.ml_inference import MLInferenceEngine, ModelNotFoundError

logger = logging.getLogger(__name__)


class CreditRiskModel:
    """Unified model interface for credit risk prediction.
    
    This class wraps the underlying inference engine and provides
    a stable API for prediction endpoints. It allows swapping between
    different model implementations without changing downstream code.
    """

    def __init__(self, model_path: Optional[str] = None, use_ml_model: bool = True):
        """Initialize the credit risk model.
        
        Args:
            model_path: Optional path to trained model artifacts directory.
                       If None, uses "models" directory.
            use_ml_model: If True, attempts to load trained ML model.
                         If False or loading fails, falls back to rule-based engine.
        """
        self.model_path = model_path or "models"
        self.use_ml_model = use_ml_model
        self.ml_engine = None
        self.rule_engine = None
        self.is_loaded = False
        
        # Try to load ML model if requested
        if use_ml_model:
            try:
                logger.info(f"Attempting to load ML model from {self.model_path}")
                self.ml_engine = MLInferenceEngine(model_dir=self.model_path)
                self.is_loaded = True
                logger.info("✓ ML model loaded successfully")
            except ModelNotFoundError as e:
                logger.warning(f"ML model not found: {e}")
                logger.info("Falling back to rule-based engine")
                self.use_ml_model = False
            except Exception as e:
                logger.error(f"Failed to load ML model: {e}")
                logger.info("Falling back to rule-based engine")
                self.use_ml_model = False
        
        # Initialize rule-based engine as fallback
        if not self.use_ml_model:
            logger.info("Initializing rule-based inference engine")
            self.rule_engine = CreditRiskInferenceEngine()
            self.is_loaded = True

    def predict(self, request: CreditRiskRequest) -> CreditRiskResponse:
        """Generate credit risk prediction.
        
        This method delegates to either the ML model or rule-based engine
        while providing a consistent interface.
        
        Args:
            request: Validated credit risk request
            
        Returns:
            CreditRiskResponse with risk assessment
            
        Raises:
            RuntimeError: If model is not loaded
        """
        if not self.is_loaded:
            raise RuntimeError("Model not loaded. Call load() first.")

        # Use ML model if available
        if self.use_ml_model and self.ml_engine is not None:
            try:
                start = time.perf_counter()
                prediction, probability = self.ml_engine.predict(request)
                logger.info(
                    f"ML inference complete: prediction={prediction} "
                    f"score={probability:.4f} ms={(time.perf_counter() - start) * 1000:.1f}"
                )
                
                risk_score = probability
                explanation = f"Risk score: {probability:.2f} (0 = safest, 1 = riskiest). "
                
                # Add context based on key factors
                factors = []
                if request.credit_score < 650:
                    factors.append("low credit score")
                if request.compute_dti() > 40:
                    factors.append("high debt-to-income ratio")
                if request.delinquencies_2y > 0:
                    factors.append("recent delinquencies")
                
                if factors:
                    explanation += f"Key concerns: {', '.join(factors)}."
                
                return CreditRiskResponse.from_risk_score(
                    risk_score=round(risk_score, 4),
                    model_version="ml_v1.0.0",
                    explanation=explanation.strip(),
                    key_factors=self._key_factors(request),
                )
                
            except Exception as e:
                logger.error(f"ML prediction failed: {e}, falling back to rule-based engine")
                # Fall back to rule-based engine on error
                if self.rule_engine is None:
                    self.rule_engine = CreditRiskInferenceEngine()
                return self.rule_engine.predict(request)
        
        # Use rule-based engine (fallback)
        return self.rule_engine.predict(request)

    def load(self, model_path: str) -> None:
        """Load model artifacts from disk.
        
        Args:
            model_path: Path to serialized model file
            
        Note:
            Currently a no-op for the deterministic engine.
            Future implementations will load trained models here.
        """
        # Placeholder for future model loading
        # e.g., self.engine = joblib.load(model_path)
        self.model_path = model_path
        self.is_loaded = True

    def get_model_version(self) -> str:
        """Get the version string of the current model.
        
        Returns:
            Model version string (e.g., "ml_v1.0.0" or "rule_v1.0.0")
        """
        if self.use_ml_model and self.ml_engine is not None:
            return "ml_v1.0.0"
        else:
            return "rule_v1.0.0"
    
    def _key_factors(self, request: CreditRiskRequest) -> Optional[dict]:
        """Input features ordered by how much they moved this score, from SHAP.
        
        Same shape as the rule engine's key_factors: 'negative' raises the risk, and
        risk_contribution is the feature's share of the total movement in percent.
        score_change is the signed movement itself; added to the base they give the score.
        """
        explained = self.ml_engine.explain(request)
        if explained is None:
            return None
        values, names, _ = explained
        total = abs(values).sum() or 1.0
        inputs = {**request.model_dump(), "debt_to_income_ratio": request.compute_dti()}
        return {
            names[i]: {
                "value": inputs[names[i]],
                "impact": "negative" if values[i] > 0 else "positive",
                "risk_contribution": round(float(abs(values[i]) / total * 100), 1),
                "score_change": round(float(values[i]), 4),
            }
            for i in abs(values).argsort()[::-1]
        }

    def get_model_info(self) -> dict:
        """Get information about the current model.
        
        Returns:
            Dictionary with model metadata (safe for public exposure)
        """
        if self.use_ml_model and self.ml_engine is not None:
            # Get metadata from ML engine
            ml_info = self.ml_engine.get_model_info()
            return {
                "model_type": ml_info.get("model_type", "unknown"),
                "model_name": ml_info.get("model_name", "unknown"),
                "training_timestamp": ml_info.get("training_timestamp", "unknown"),
                "feature_count": ml_info.get("feature_count", 0),
                "schema_version": ml_info.get("schema_version", "unknown"),
                "evaluation_metrics": ml_info.get("evaluation_metrics", {}),
                "is_loaded": ml_info.get("is_loaded", False),
                "engine": "ml",
                "model_version": "ml_v1.0.0",  # Add model_version field
            }
        else:
            # Rule-based engine metadata
            return {
                "model_type": "rule_based",
                "model_name": "deterministic_engine",
                "training_timestamp": "N/A",
                "feature_count": 6,
                "schema_version": "N/A",
                "evaluation_metrics": {},
                "is_loaded": self.is_loaded,
                "engine": "rule_based",
                "model_version": "rule_v1.0.0",  # Add model_version field
            }


# Global model instance (singleton pattern for API)
# This allows the model to be loaded once and reused across requests
_model_instance: Optional[CreditRiskModel] = None


def set_model_instance(model: CreditRiskModel) -> None:
    """Set global model instance (called during startup).
    
    Args:
        model: Model instance to set as global
    """
    global _model_instance
    _model_instance = model
    model_loaded = model.is_loaded if model else False
    logger.info(f"Model instance set, model_loaded={model_loaded}")


def get_model() -> CreditRiskModel:
    """Get global model instance (singleton pattern).
    
    Returns:
        CreditRiskModel: Global model instance
        
    Raises:
        RuntimeError: If model is not loaded and startup safety didn't run
        
    Note:
        Model should be preloaded during startup via startup_safety module.
        Lazy loading is NOT used in production for predictable behavior.
    """
    global _model_instance
    
    if _model_instance is None:
        # This should never happen in production if startup checks ran
        logger.error(
            "Model accessed before startup initialization. "
            "This indicates a configuration error.",
            extra={"event": "model_not_initialized"}
        )
        raise RuntimeError(
            "Model not initialized. Application may not have started correctly. "
            "Please check health endpoint for diagnostics."
        )
    
    return _model_instance


def reload_model(model_path: Optional[str] = None) -> CreditRiskModel:
    """Reload the global model instance.
    
    Use this function to hot-swap models without restarting the server.
    
    Args:
        model_path: Optional path to new model artifacts
        
    Returns:
        Newly loaded CreditRiskModel instance
    """
    global _model_instance
    _model_instance = CreditRiskModel(model_path=model_path)
    if model_path:
        _model_instance.load(model_path)
    return _model_instance


def _reset_model_instance() -> None:
    """Reset the global model instance to None.
    
    FOR TESTING ONLY. This function is used by test fixtures to ensure
    clean state between test sessions.
    
    Warning:
        Never call this in production code! It will break all predictions.
    """
    global _model_instance
    _model_instance = None
