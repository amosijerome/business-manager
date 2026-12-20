from datetime import date, timedelta

from app import app
from fastapi.testclient import TestClient


client = TestClient(app)


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_empty_history_returns_limitation():
    response = client.post("/forecast", json={
        "history": [],
        "horizon_days": 30,
        "granularity": "weekly",
    })
    assert response.status_code == 200
    assert response.json()["available"] is False


def test_insufficient_history_returns_limitation():
    response = client.post("/forecast", json={
        "history": [{"date": f"2026-01-{index:02d}", "sales": 100 + index} for index in range(1, 10)],
        "horizon_days": 30,
        "granularity": "daily",
    })
    assert response.status_code == 200
    assert response.json()["available"] is False
    assert response.json()["forecasts"] == []


def test_forecast_returns_evaluated_metrics_and_baseline():
    history = [
        {"date": f"2026-01-{day:02d}", "sales": 100 + day * 10}
        for day in range(1, 15)
    ]
    response = client.post("/forecast", json={
        "history": history,
        "horizon_days": 30,
        "granularity": "daily",
    })
    assert response.status_code == 200
    body = response.json()
    assert body["available"] is True
    assert body["metrics"]["evaluation"] == "chronological_holdout"
    assert "baseline_mae" in body["metrics"]
    assert "model_comparison" in body
    assert "naive_baseline" in body["model_comparison"]
    assert len(body["forecasts"]) == 30
    # Verify linear upward trend continues past last value (240).
    assert body["forecasts"][0]["sales"] > 235


def test_duplicate_dates_are_aggregated_not_dropped():
    history = [
        {"date": f"2026-01-{day:02d}", "sales": 100}
        for day in range(1, 13)
    ]
    history.append({"date": "2026-01-05", "sales": 50})
    response = client.post("/forecast", json={
        "history": history,
        "horizon_days": 7,
        "granularity": "daily",
    })
    assert response.status_code == 200
    body = response.json()
    day5 = next(row for row in body["history"] if row["date"] == "2026-01-05")
    assert day5["sales"] == 150.0


def test_missing_weeks_are_zero_filled_and_horizon_covers_full_window():
    start = date(2026, 1, 5)  # Monday
    history = []
    for week in range(13):
        if week == 5:
            continue  # gap week should be filled with 0.0
        history.append({"date": (start + timedelta(weeks=week)).isoformat(), "sales": 200 + week * 10})
    response = client.post("/forecast", json={
        "history": history,
        "horizon_days": 30,
        "granularity": "weekly",
    })
    assert response.status_code == 200
    body = response.json()
    assert body["available"] is True
    assert len(body["history"]) == 13
    assert body["history"][5]["sales"] == 0.0
    # ceil(30 / 7) == 5 weekly steps
    assert len(body["forecasts"]) == 5


def test_anomalies_detects_spike_even_when_mad_is_zero():
    response = client.post("/anomalies", json={
        "values": [10, 10, 10, 10, 10, 10, 10, 10, 500],
        "dates": [f"2026-01-0{i}" for i in range(1, 10)],
    })
    assert response.status_code == 200
    body = response.json()
    assert body["available"] is True
    assert len(body["anomalies"]) == 1
    assert body["anomalies"][0]["value"] == 500.0
    assert body["anomalies"][0]["date"] == "2026-01-09"


def test_anomalies_rejects_mismatched_dates_length():
    response = client.post("/anomalies", json={
        "values": [10, 20, 30, 40, 50, 60, 70, 80],
        "dates": ["2026-01-01"],
    })
    assert response.status_code == 422


def _risk_features():
    return [
        {"product_id": i, "sales": s, "revenue": r, "cost_of_goods_sold": c,
         "gross_profit": r - c, "current_stock": st, "reorder_level": rl,
         "stock_holding_days": hd, "units_sold": s, "revenue_growth_percent": g,
         "damage_events": 0, "exception_count": e}
        for i, (s, r, c, st, rl, hd, g, e) in enumerate([
            (120, 300000, 180000, 40, 20, 12, 5.0, 1),
            (80, 200000, 150000, 15, 20, 8, 2.0, 3),
            (30, 60000, 55000, 8, 20, 150, -10.0, 0),
            (150, 450000, 250000, 60, 20, 5, 15.0, 0),
            (10, 20000, 18000, 5, 20, 300, -40.0, 7),
            (60, 150000, 120000, 25, 20, 30, 8.0, 2),
        ])
    ]


def test_ml_predict_requires_five_features():
    response = client.post("/risk/predict", json={"features": _risk_features()[:4]})
    assert response.status_code == 200
    body = response.json()
    assert body["available"] is False
    assert body["predictions"] == []


def test_ml_predict_returns_predictions_and_metrics_including_wape():
    response = client.post("/risk/predict", json={"features": _risk_features(), "method": "ensemble"})
    assert response.status_code == 200
    body = response.json()
    assert body["available"] is True
    assert body["total_products"] == 6
    assert len(body["predictions"]) == 6
    prediction = body["predictions"][0]
    for key in ("product_id", "risk_score", "risk_level", "anomaly_detected", "ml_raw_score"):
        assert key in prediction
    # The WAPE metric must compute without a NameError when actual_sum > 0.
    assert "wape_percent" in body["metrics"]
    assert body["metrics"]["wape_percent"] is not None
    # Anomaly and cluster summaries should be present.
    assert "anomalies_detected" in body["anomaly_summary"]
    assert "num_clusters" in body["cluster_summary"]
    assert len(body["limitations"]) >= 3


def test_ml_predict_single_method_still_returns_metrics():
    for method in ("random_forest", "xgboost", "ensemble"):
        response = client.post("/risk/predict", json={"features": _risk_features(), "method": method})
        assert response.status_code == 200, method
        body = response.json()
        assert body["available"] is True
        assert "wape_percent" in body["metrics"]


def test_ml_explain_returns_shap_feature_contributions():
    response = client.post("/risk/explain", json={"features": _risk_features(), "method": "ensemble"})
    assert response.status_code == 200
    body = response.json()
    assert body["available"] is True
    assert body["shap_available"] is True
    assert body["total_explanations"] == 6
    explanation = body["explanations"][0]
    for key in ("product_id", "risk_score", "expected_value", "method", "features"):
        assert key in explanation
    assert len(explanation["features"]) > 0
    feature = explanation["features"][0]
    for key in ("feature", "shap_value", "feature_value", "abs_importance"):
        assert key in feature
    # features are sorted by absolute importance descending
    importances = [f["abs_importance"] for f in explanation["features"]]
    assert importances == sorted(importances, reverse=True)


def test_ml_explain_requires_five_features():
    response = client.post("/risk/explain", json={"features": _risk_features()[:4]})
    assert response.status_code == 200
    body = response.json()
    assert body["available"] is False
    assert body["explanations"] == []
