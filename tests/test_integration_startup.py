"""Integration test for ML stability with actual server startup."""


def test_full_startup_cycle():
    """Test complete application startup with all checks."""
    print("=" * 70)
    print("FULL APPLICATION STARTUP TEST")
    print("=" * 70)
    
    # Import and configure
    from app.core.logging_config import configure_logging
    from app.core.startup_safety import perform_startup_checks
    from app.ml.model import get_model, set_model_instance
    
    # Configure logging
    configure_logging()
    print("\n[OK] Logging configured")
    
    # Perform startup checks (like main.py does)
    print("\n[CHECKING] Running startup checks...")
    startup_status = perform_startup_checks()
    
    # Validate results
    print(f"\n[OK] Startup complete in {startup_status.startup_time_ms:.2f}ms")
    print(f"  - Healthy: {startup_status.is_healthy}")
    print(f"  - Degraded: {startup_status.is_degraded}")
    print(f"  - Model Loaded: {startup_status.model_loaded}")
    print(f"  - SHAP Available: {startup_status.shap_available}")
    
    if startup_status.errors:
        print(f"\n  Errors/Warnings ({len(startup_status.errors)}):")
        for err in startup_status.errors:
            print(f"    [{err.severity}] {err.component}: {err.error}")
    
    # Get model and check info
    print("\n[CHECKING] Checking model instance...")
    model = get_model()
    model_info = model.get_model_info()
    
    print(f"\n[OK] Model Information:")
    print(f"  - Engine: {model_info.get('engine')}")
    print(f"  - Type: {model_info.get('model_type')}")
    print(f"  - Name: {model_info.get('model_name')}")
    print(f"  - Version: {model_info.get('model_version')}")
    print(f"  - Training Timestamp: {model_info.get('training_timestamp')}")
    print(f"  - Feature Count: {model_info.get('feature_count')}")
    print(f"  - Schema Version: {model_info.get('schema_version')}")
    print(f"  - Loaded: {model_info.get('is_loaded')}")
    
    # Test singleton
    model2 = get_model()
    is_singleton = model is model2
    print(f"\n[OK] Singleton Pattern: {'PASS' if is_singleton else 'FAIL'}")
    
    # Test prediction (quick sanity check)
    print("\n[CHECKING] Testing prediction...")
    from app.schemas.request import CreditRiskRequest
    
    test_request = CreditRiskRequest(
        annual_income=75000,
        monthly_debt=2000,
        credit_score=720,
        loan_amount=25000,
        loan_term_months=36,
        employment_length_years=5,
        home_ownership="RENT",
        purpose="debt_consolidation",
        number_of_open_accounts=8,
        delinquencies_2y=0,
        inquiries_6m=1
    )
    
    try:
        response = model.predict(test_request)
        print(f"[OK] Prediction successful (response type: {type(response).__name__})")
        prediction_success = True
    except Exception as e:
        print(f"[FAIL] Prediction failed: {e}")
        prediction_success = False
    
    # Summary
    print("\n" + "=" * 70)
    print("VALIDATION SUMMARY")
    print("=" * 70)
    
    checks = {
        "Startup completed": startup_status.startup_time_ms is not None,
        "Model loaded": startup_status.model_loaded,
        "No critical errors": startup_status.is_healthy,
        "Singleton pattern": is_singleton,
        "Model info available": model_info.get('model_version') is not None,
        "Prediction works": prediction_success,
    }
    
    for check, passed in checks.items():
        status = "[PASS]" if passed else "[FAIL]"
        print(f"  {check:30} {status}")
    
    failed = [name for name, passed in checks.items() if not passed]
    assert not failed, failed
