from __future__ import annotations

import math
from datetime import date, timedelta
from typing import Literal

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error

try:
    from xgboost import XGBRegressor
except ImportError:
    XGBRegressor = None


app = FastAPI(
    title="Retail AI Forecasting Service",
    version="1.0.0",
    description="Evaluated, data-backed retail sales and anomaly forecasting.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class HistoryPoint(BaseModel):
    date: date
    sales: float = Field(ge=0)


class ForecastRequest(BaseModel):
    history: list[HistoryPoint]
    horizon_days: Literal[7, 30, 90, 180]
    granularity: Literal["daily", "weekly"] = "weekly"


class AnomalyRequest(BaseModel):
    values: list[float]
    dates: list[date] | None = None


def build_features(series: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    rows = []
    targets = []
    for i in range(4, len(series)):
        rows.append([
            series[i - 1],
            series[i - 2],
            series[i - 3],
            series[i - 4],
            float(np.mean(series[max(0, i - 4):i])),
            float(i),
        ])
        targets.append(series[i])
    return np.asarray(rows, dtype=float), np.asarray(targets, dtype=float)


def evaluate_model(model, x: np.ndarray, y: np.ndarray) -> tuple[float, float, float]:
    split = max(4, int(len(x) * 0.8))
    if split >= len(x):
        raise ValueError("Not enough observations for chronological evaluation.")
    model.fit(x[:split], y[:split])
    predictions = model.predict(x[split:])
    actual = y[split:]
    mae = float(mean_absolute_error(actual, predictions))
    rmse = float(math.sqrt(mean_squared_error(actual, predictions)))
    mape = float(np.mean(np.abs((actual - predictions) / np.where(actual == 0, 1, actual))) * 100)
    return mae, rmse, mape


@app.get("/health")
def health():
    return {"status": "healthy", "engine": "scikit-learn retail forecasting"}


@app.post("/forecast")
def forecast(request: ForecastRequest):
    frame = pd.DataFrame(
        [{"date": point.date, "sales": point.sales} for point in request.history],
        columns=["date", "sales"],
    )
    frame = frame.drop_duplicates(subset=["date"]).sort_values("date")
    if len(frame) < 12:
        return {
            "available": False,
            "reason": "At least 12 dated observations are required before a model forecast is reliable.",
            "method": None,
            "metrics": None,
            "forecasts": [],
            "history": frame.to_dict(orient="records"),
        }
    active_periods = int((frame["sales"].astype(float) > 0).sum())
    if active_periods < 8:
        return {
            "available": False,
            "reason": "At least 12 dated observations with sales in at least 8 periods are required before a model forecast is reliable.",
            "method": None,
            "metrics": None,
            "forecasts": [],
            "history": frame.to_dict(orient="records"),
        }

    values = frame["sales"].astype(float).to_numpy()
    x, y = build_features(values)
    if len(x) < 8:
        return {
            "available": False,
            "reason": "Insufficient observations remain after lag-feature preparation.",
            "method": None,
            "metrics": None,
            "forecasts": [],
            "history": frame.to_dict(orient="records"),
        }

    candidates = {
        "linear_regression": LinearRegression(),
        "random_forest": RandomForestRegressor(n_estimators=200, random_state=42, min_samples_leaf=2),
    }
    if XGBRegressor is not None and len(x) >= 20:
        candidates["xgboost"] = XGBRegressor(
            n_estimators=150,
            max_depth=3,
            learning_rate=0.05,
            random_state=42,
            objective="reg:squarederror",
        )

    evaluated = []
    for name, model in candidates.items():
        try:
            mae, rmse, mape = evaluate_model(model, x, y)
            evaluated.append((mae, name, model))
        except ValueError:
            continue
    if not evaluated:
        raise HTTPException(status_code=422, detail="Chronological model evaluation could not be completed.")

    _, selected_name, selected = min(evaluated, key=lambda item: item[0])
    split = max(4, int(len(x) * 0.8))
    selected.fit(x[:split], y[:split])

    residuals = y[split:] - selected.predict(x[split:])
    residual_std = float(np.std(residuals, ddof=1)) if len(residuals) > 1 else 0.0
    recursive = values.tolist()
    step = 1 if request.granularity == "daily" else 7
    horizon_steps = max(1, request.horizon_days // step)
    last_date = frame["date"].iloc[-1]
    forecasts = []
    for step_index in range(horizon_steps):
        i = len(recursive)
        feature = np.asarray([[
            recursive[-1],
            recursive[-2],
            recursive[-3],
            recursive[-4],
            float(np.mean(recursive[-4:])),
            float(i),
        ]], dtype=float)
        predicted = max(0.0, float(selected.predict(feature)[0]))
        recursive.append(predicted)
        forecast_date = last_date + timedelta(days=step * (step_index + 1))
        forecasts.append({
            "date": forecast_date.isoformat(),
            "sales": round(predicted, 2),
            "lower_bound": round(max(0.0, predicted - 1.96 * residual_std), 2),
            "upper_bound": round(predicted + 1.96 * residual_std, 2),
        })

    mae, rmse, mape = evaluate_model(
        candidates[selected_name],
        x,
        y,
    )
    return {
        "available": True,
        "reason": None,
        "method": selected_name,
        "granularity": request.granularity,
        "horizon_days": request.horizon_days,
        "metrics": {
            "mae": round(mae, 4),
            "rmse": round(rmse, 4),
            "mape_percent": round(mape, 4),
            "evaluation": "chronological_holdout",
        },
        "confidence": "uncalibrated_model_interval",
        "forecasts": forecasts,
        "history": frame.to_dict(orient="records"),
        "limitations": [
            "This is a statistical forecast from recorded sales, not a guarantee.",
            "Confidence bounds use residual variation and are not calibrated probability intervals.",
            "Seasonal, promotional and stock-availability effects are not guaranteed to be captured.",
        ],
    }


@app.post("/anomalies")
def anomalies(request: AnomalyRequest):
    if len(request.values) < 8:
        return {
            "available": False,
            "reason": "At least 8 observations are required for robust anomaly detection.",
            "anomalies": [],
        }
    values = np.asarray(request.values, dtype=float)
    median = float(np.median(values))
    mad = float(np.median(np.abs(values - median)))
    if mad == 0:
        modified_z = np.zeros(len(values))
    else:
        modified_z = 0.6745 * (values - median) / mad
    rows = []
    for index, score in enumerate(modified_z):
        if abs(float(score)) >= 3.5:
            rows.append({
                "index": index,
                "date": request.dates[index].isoformat() if request.dates and index < len(request.dates) else None,
                "value": float(values[index]),
                "modified_z_score": round(float(score), 3),
                "severity": "high" if abs(float(score)) >= 5 else "moderate",
            })
    return {
        "available": True,
        "method": "median_absolute_deviation",
        "threshold": 3.5,
        "anomalies": rows,
    }
