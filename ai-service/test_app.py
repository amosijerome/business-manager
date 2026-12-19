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


def test_forecast_returns_evaluated_metrics():
    history = [
        {"date": f"2026-01-{day:02d}", "sales": 100 + day * 10}
        for day in range(1, 13)
    ]
    response = client.post("/forecast", json={
        "history": history,
        "horizon_days": 30,
        "granularity": "daily",
    })
    assert response.status_code == 200
    assert response.json()["available"] is True
    assert response.json()["metrics"]["evaluation"] == "chronological_holdout"
