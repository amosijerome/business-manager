from __future__ import annotations

import math
from datetime import date, timedelta
from typing import Literal

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator
from sklearn.base import clone
from sklearn.cluster import KMeans
from sklearn.ensemble import IsolationForest, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.preprocessing import StandardScaler

try:
    import shap
except ImportError:
    shap = None

try:
    from xgboost import XGBRegressor
except ImportError:
    XGBRegressor = None


app = FastAPI(
    title="Retail AI Decision-Support Service",
    version="2.0.0",
    description="ML-powered retail sales forecasting, anomaly detection, risk prediction, and explainable AI.",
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

    @model_validator(mode="after")
    def validate_finite_sales(self) -> "HistoryPoint":
        if not math.isfinite(self.sales):
            raise ValueError("Sales values must be finite numbers.")
        return self


class ForecastRequest(BaseModel):
    history: list[HistoryPoint]
    horizon_days: Literal[7, 30, 90, 180]
    granularity: Literal["daily", "weekly"] = "weekly"


class AnomalyRequest(BaseModel):
    values: list[float]
    dates: list[date] | None = None

    @model_validator(mode="after")
    def validate_inputs(self) -> "AnomalyRequest":
        if any(not math.isfinite(v) for v in self.values):
            raise ValueError("All anomaly values must be finite numbers.")
        if self.dates is not None and len(self.dates) != len(self.values):
            raise ValueError("dates length must match values length when provided.")
        return self


class RiskFeature(BaseModel):
    product_id: int | None = None
    sales: float = Field(ge=0)
    revenue: float = Field(ge=0)
    cost_of_goods_sold: float = Field(ge=0)
    gross_profit: float
    current_stock: float = Field(ge=0)
    reorder_level: float = Field(ge=0)
    stock_holding_days: float = Field(ge=0)
    units_sold: float = Field(ge=0)
    revenue_growth_percent: float
    damage_events: int = Field(ge=0, default=0)
    exception_count: int = Field(ge=0, default=0)


class RiskPredictionRequest(BaseModel):
    features: list[RiskFeature]
    method: Literal["random_forest", "xgboost", "ensemble"] = "ensemble"


def prepare_time_series(history: list[HistoryPoint], granularity: Literal["daily", "weekly"]) -> pd.DataFrame:
    if not history:
        return pd.DataFrame(columns=["date", "sales"])

    raw = pd.DataFrame([{"date": point.date, "sales": float(point.sales)} for point in history])
    if granularity == "weekly":
        # Align each date to its ISO Monday week start and aggregate duplicates.
        raw["date"] = raw["date"].apply(lambda d: d - timedelta(days=d.weekday()))
    frame = raw.groupby("date", as_index=False)["sales"].sum().sort_values("date").reset_index(drop=True)

    # Reindex missing calendar days/weeks to 0.0 so lag features are evenly spaced.
    step = 1 if granularity == "daily" else 7
    min_date = frame["date"].iloc[0]
    max_date = frame["date"].iloc[-1]
    expected_dates = []
    cursor = min_date
    while cursor <= max_date:
        expected_dates.append(cursor)
        cursor += timedelta(days=step)

    full = pd.DataFrame({"date": expected_dates}).merge(frame, on="date", how="left")
    full["sales"] = full["sales"].fillna(0.0).astype(float)
    return full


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


def compute_metrics(actual: np.ndarray, predictions: np.ndarray) -> dict[str, float | None]:
    preds = np.maximum(0.0, predictions)
    mae = float(mean_absolute_error(actual, preds))
    rmse = float(math.sqrt(mean_squared_error(actual, preds)))
    non_zero_mask = actual != 0
    mape: float | None = None
    if np.any(non_zero_mask):
        mape = float(np.mean(np.abs((actual[non_zero_mask] - preds[non_zero_mask]) / actual[non_zero_mask])) * 100)
    actual_sum = float(np.sum(np.abs(actual)))
    wape: float | None = float(np.sum(np.abs(actual - preds)) / actual_sum * 100) if actual_sum > 0 else None
    r2: float | None = float(r2_score(actual, preds)) if len(actual) >= 2 and float(np.std(actual)) > 0 else None
    return {
        "mae": round(mae, 4),
        "rmse": round(rmse, 4),
        "mape_percent": round(mape, 4) if mape is not None else None,
        "wape_percent": round(wape, 4) if wape is not None else None,
        "r2": round(r2, 4) if r2 is not None else None,
    }


def evaluate_model(model, x: np.ndarray, y: np.ndarray) -> tuple[dict[str, float | None], np.ndarray]:
    split = max(4, int(len(x) * 0.8))
    if split >= len(x):
        raise ValueError("Not enough observations for chronological evaluation.")
    fitted = clone(model)
    fitted.fit(x[:split], y[:split])
    predictions = np.maximum(0.0, fitted.predict(x[split:]))
    actual = y[split:]
    metrics = compute_metrics(actual, predictions)
    residuals = actual - predictions
    return metrics, residuals


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "version": app.version,
        "engine": "scikit-learn retail forecasting",
        "xgboost_available": XGBRegressor is not None,
    }


@app.post("/forecast")
def forecast(request: ForecastRequest):
    frame = prepare_time_series(request.history, request.granularity)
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

    split = max(4, int(len(x) * 0.8))
    if split >= len(x):
        raise HTTPException(status_code=422, detail="Not enough observations for chronological holdout split.")

    # Naive last-value baseline on the identical chronological holdout split.
    naive_preds = x[split:, 0]  # lag-1 value
    naive_metrics = compute_metrics(y[split:], naive_preds)
    naive_residuals = y[split:] - naive_preds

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

    evaluated: list[tuple[float, str, dict[str, float | None], np.ndarray]] = [
        (float(naive_metrics["mae"]), "naive_baseline", naive_metrics, naive_residuals)
    ]
    model_comparison: dict[str, dict[str, float | None]] = {
        "naive_baseline": naive_metrics,
    }
    for name, model in candidates.items():
        try:
            metrics, residuals = evaluate_model(model, x, y)
            model_comparison[name] = metrics
            evaluated.append((float(metrics["mae"]), name, metrics, residuals))
        except ValueError:
            continue

    best_mae, selected_name, selected_metrics, holdout_residuals = min(evaluated, key=lambda item: item[0])
    residual_std = float(np.std(holdout_residuals, ddof=1)) if len(holdout_residuals) > 1 else 0.0

    # Refit the winning ML model on all historical observations for forecasting,
    # while keeping holdout evaluation metrics strictly leakage-free.
    fitted_model = None
    if selected_name != "naive_baseline":
        fitted_model = clone(candidates[selected_name])
        fitted_model.fit(x, y)

    recursive = values.tolist()
    step = 1 if request.granularity == "daily" else 7
    horizon_steps = max(1, math.ceil(request.horizon_days / step))
    last_date = frame["date"].iloc[-1]
    forecasts = []
    for step_index in range(horizon_steps):
        if fitted_model is None:
            predicted = max(0.0, float(recursive[-1]))
        else:
            i = len(recursive)
            feature = np.asarray([[
                recursive[-1],
                recursive[-2],
                recursive[-3],
                recursive[-4],
                float(np.mean(recursive[-4:])),
                float(i),
            ]], dtype=float)
            predicted = max(0.0, float(fitted_model.predict(feature)[0]))
        recursive.append(predicted)
        forecast_date = last_date + timedelta(days=step * (step_index + 1))
        # Widen interval with square root of forecast step for multi-step uncertainty.
        bound_margin = 1.96 * residual_std * math.sqrt(step_index + 1)
        forecasts.append({
            "date": forecast_date.isoformat(),
            "sales": round(predicted, 2),
            "lower_bound": round(max(0.0, predicted - bound_margin), 2),
            "upper_bound": round(predicted + bound_margin, 2),
        })

    return {
        "available": True,
        "reason": None,
        "method": selected_name,
        "granularity": request.granularity,
        "horizon_days": request.horizon_days,
        "observations_total": int(len(frame)),
        "observations_active": active_periods,
        "train_samples": int(split),
        "test_samples": int(len(x) - split),
        "metrics": {
            **selected_metrics,
            "baseline_mae": naive_metrics["mae"],
            "beats_baseline": bool(selected_name != "naive_baseline" and best_mae < float(naive_metrics["mae"])),
            "evaluation": "chronological_holdout",
        },
        "model_comparison": model_comparison,
        "confidence": "uncalibrated_model_interval",
        "forecasts": forecasts,
        "history": frame.to_dict(orient="records"),
        "limitations": [
            "This is a statistical forecast from recorded sales, not a guarantee.",
            "Confidence bounds use holdout residual variation scaled across steps and are not calibrated probability intervals.",
            "Missing calendar periods between the first and last recorded date are zero-filled before lag preparation.",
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
    method = "median_absolute_deviation"
    threshold = 3.5

    if mad > 0:
        scores = 0.6745 * (values - median) / mad
    else:
        # Common retail case: >=50% identical values (e.g., zeros or flat daily sales).
        # Fallback to IQR scale, then to non-median robust spread so real spikes are detected.
        q1, q3 = np.percentile(values, [25, 75])
        iqr = float(q3 - q1)
        if iqr > 0:
            method = "interquartile_range_fallback"
            threshold = 1.5
            lower = q1 - 1.5 * iqr
            upper = q3 + 1.5 * iqr
            scores = np.where(
                values > upper,
                (values - q3) / iqr,
                np.where(values < lower, (values - q1) / iqr, 0.0),
            )
        else:
            # All values within IQR are equal to the median; flag exact deviations from constant baseline.
            method = "constant_baseline_deviation"
            threshold = 3.5
            nonzero = values != median
            if np.any(nonzero):
                scale = max(abs(median), 1.0)
                scores = np.where(nonzero, (values - median) / scale * threshold, 0.0)
            else:
                scores = np.zeros(len(values))

    rows = []
    for index, score in enumerate(scores):
        is_anomaly = (
            abs(float(score)) > threshold
            if method == "interquartile_range_fallback"
            else abs(float(score)) >= threshold
        )
        if is_anomaly:
            rows.append({
                "index": index,
                "date": request.dates[index].isoformat() if request.dates and index < len(request.dates) else None,
                "value": float(values[index]),
                "modified_z_score": round(float(score), 3),
                "severity": "high" if abs(float(score)) >= (3.0 if method == "interquartile_range_fallback" else 5.0) else "moderate",
            })
    return {
        "available": True,
        "method": method,
        "threshold": threshold,
        "anomalies": rows,
    }


def extract_risk_features(features: list[RiskFeature]) -> tuple[np.ndarray, list[str]]:
    """Convert RiskFeature list into a feature matrix with column names."""
    columns = [
        "sales",
        "revenue",
        "cost_of_goods_sold",
        "gross_profit",
        "current_stock",
        "reorder_level",
        "stock_holding_days",
        "units_sold",
        "revenue_growth_percent",
        "damage_events",
        "exception_count",
    ]
    matrix = np.asarray([
        [
            f.sales,
            f.revenue,
            f.cost_of_goods_sold,
            f.gross_profit,
            f.current_stock,
            f.reorder_level,
            f.stock_holding_days,
            f.units_sold,
            f.revenue_growth_percent,
            float(f.damage_events),
            float(f.exception_count),
        ]
        for f in features
    ], dtype=float)
    return matrix, columns


def train_risk_models(X: np.ndarray, y: np.ndarray, method: str) -> dict:
    """Train ML risk models and return fitted models with evaluation metrics."""
    split = max(4, int(len(X) * 0.8))
    if split >= len(X):
        raise ValueError("Not enough observations for chronological holdout split.")

    candidates: dict[str, object] = {}
    if method in ("random_forest", "ensemble"):
        candidates["random_forest"] = RandomForestRegressor(
            n_estimators=200, random_state=42, min_samples_leaf=2
        )
    if method in ("xgboost", "ensemble") and XGBRegressor is not None and len(X) >= 20:
        candidates["xgboost"] = XGBRegressor(
            n_estimators=150,
            max_depth=3,
            learning_rate=0.05,
            random_state=42,
            objective="reg:squarederror",
        )

    if not candidates:
        candidates["linear_regression"] = LinearRegression()

    evaluated: list[tuple[float, str, dict[str, float | None], np.ndarray]] = []
    model_comparison: dict[str, dict[str, float | None]] = {}

    for name, model in candidates.items():
        try:
            fitted = clone(model)
            fitted.fit(X[:split], y[:split])
            predictions = np.maximum(0.0, fitted.predict(X[split:]))
            actual = y[split:]
            mae = float(mean_absolute_error(actual, predictions))
            rmse = float(math.sqrt(mean_squared_error(actual, predictions)))
            non_zero_mask = actual != 0
            mape = None
            if np.any(non_zero_mask):
                mape = float(np.mean(np.abs((actual[non_zero_mask] - predictions[non_zero_mask]) / actual[non_zero_mask])) * 100)
            actual_sum = float(np.sum(np.abs(actual)))
            wape = float(np.sum(np.abs(actual - predictions)) / actual_sum * 100) if actual_sum > 0 else None
            r2 = float(r2_score(actual, predictions)) if len(actual) >= 2 and float(np.std(actual)) > 0 else None
            model_comparison[name] = {
                "mae": round(mae, 4),
                "rmse": round(rmse, 4),
                "mape_percent": round(mape, 4) if mape is not None else None,
                "wape_percent": round(wape, 4) if wape is not None else None,
                "r2": round(r2, 4) if r2 is not None else None,
            }
            evaluated.append((mae, name, model_comparison[name], actual - predictions))
        except ValueError:
            continue

    best_mae, selected_name, selected_metrics, holdout_residuals = min(evaluated, key=lambda item: item[0])

    # Refit the winning model on all data for production predictions.
    fitted_model = clone(candidates[selected_name])
    fitted_model.fit(X, y)

    # Isolation Forest for anomaly detection on risk features.
    iso_forest = IsolationForest(
        n_estimators=100,
        contamination=0.1,
        random_state=42,
    )
    iso_forest.fit(X)
    anomaly_scores = iso_forest.decision_function(X)
    anomaly_labels = iso_forest.predict(X)  # -1 = anomaly, 1 = normal

    # K-Means clustering for risk profile segmentation.
    kmeans = KMeans(
        n_clusters=min(3, max(2, len(X) // 5)),
        random_state=42,
        n_init=10,
    )
    kmeans.fit(X)
    cluster_labels = kmeans.predict(X)
    cluster_centers = kmeans.cluster_centers_

    return {
        "model": fitted_model,
        "model_name": selected_name,
        "model_comparison": model_comparison,
        "metrics": selected_metrics,
        "isolation_forest": iso_forest,
        "anomaly_scores": anomaly_scores,
        "anomaly_labels": anomaly_labels,
        "kmeans": kmeans,
        "cluster_labels": cluster_labels,
        "cluster_centers": cluster_centers,
        "split": split,
        "residual_std": float(np.std(holdout_residuals, ddof=1)) if len(holdout_residuals) > 1 else 0.0,
    }


def compute_risk_score(
    features: np.ndarray,
    trained: dict,
    feature_columns: list[str],
) -> list[dict]:
    """Compute ML-based risk scores for each feature row."""
    model = trained["model"]
    iso_forest = trained["isolation_forest"]
    kmeans = trained["kmeans"]
    residual_std = trained["residual_std"]

    predictions = np.maximum(0.0, model.predict(features))
    anomaly_scores = iso_forest.decision_function(features)
    anomaly_labels = iso_forest.predict(features)
    cluster_labels = kmeans.predict(features)

    results = []
    for i in range(len(features)):
        ml_score = float(predictions[i])
        # Combine ML score with anomaly detection: anomalies increase risk.
        anomaly_adjustment = 0.0
        if anomaly_labels[i] == -1:
            anomaly_adjustment = min(20.0, abs(float(anomaly_scores[i])) * 10.0)
        cluster_id = int(cluster_labels[i])
        center = trained["cluster_centers"][cluster_id]
        # Distance from cluster center indicates how atypical this risk profile is.
        center_distance = float(np.linalg.norm(features[i] - center))
        center_adjustment = min(15.0, center_distance * 0.5)

        raw_score = ml_score + anomaly_adjustment + center_adjustment
        risk_score = max(0, min(100, int(round(raw_score))))

        if risk_score >= 85:
            risk_level = "critical"
        elif risk_score >= 65:
            risk_level = "high"
        elif risk_score >= 35:
            risk_level = "moderate"
        else:
            risk_level = "low"

        results.append({
            "risk_score": risk_score,
            "risk_level": risk_level,
            "ml_raw_score": round(ml_score, 2),
            "anomaly_detected": bool(anomaly_labels[i] == -1),
            "anomaly_score": round(float(anomaly_scores[i]), 4),
            "cluster_id": cluster_id,
            "center_distance": round(center_distance, 4),
            "confidence": "uncalibrated_model_interval",
        })
    return results


def explain_risk_with_shap(
    features: np.ndarray,
    trained: dict,
    feature_columns: list[str],
    row_index: int,
) -> dict | None:
    """Generate SHAP-based explanation for a single risk prediction row."""
    if shap is None:
        return None
    model = trained["model"]
    try:
        explainer = shap.TreeExplainer(model)
        shap_values = explainer.shap_values(features)
        if isinstance(shap_values, list):
            shap_values = shap_values[0]
        row_shap = shap_values[row_index]
        feature_importance = []
        for j, col in enumerate(feature_columns):
            feature_importance.append({
                "feature": col,
                "shap_value": round(float(row_shap[j]), 4),
                "feature_value": round(float(features[row_index][j]), 4),
                "abs_importance": round(abs(float(row_shap[j])), 4),
            })
        feature_importance.sort(key=lambda x: x["abs_importance"], reverse=True)
        expected_value = explainer.expected_value
        if isinstance(expected_value, np.ndarray):
            expected_value = expected_value.item() if expected_value.size == 1 else float(expected_value[0])
        expected_value = float(expected_value)
        return {
            "expected_value": round(expected_value, 4),
            "features": feature_importance[:10],
            "method": "shap_tree_explainer",
        }
    except Exception:
        return None


@app.post("/risk/predict")
def risk_predict(request: RiskPredictionRequest):
    if len(request.features) < 5:
        return {
            "available": False,
            "reason": "At least 5 product feature records are required for ML risk model training.",
            "predictions": [],
        }

    X, feature_columns = extract_risk_features(request.features)

    # Build a target risk score from observable risk signals.
    y = np.asarray([
        min(100, max(0, int(round(
            (max(0, -f.gross_profit) / max(f.revenue, 1.0)) * 40
            + (f.stock_holding_days / 90.0) * 25
            + (min(f.exception_count, 5) / 5.0) * 20
            + (max(0, -f.revenue_growth_percent) / 20.0) * 15
        )))) for f in request.features
    ], dtype=float)

    try:
        trained = train_risk_models(X, y, request.method)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))

    predictions = compute_risk_score(X, trained, feature_columns)

    # Attach product IDs to predictions.
    for i, pred in enumerate(predictions):
        pred["product_id"] = request.features[i].product_id

    return {
        "available": True,
        "method": trained["model_name"],
        "model_comparison": trained["model_comparison"],
        "metrics": trained["metrics"],
        "evaluation": "chronological_holdout",
        "total_products": len(predictions),
        "critical_count": sum(1 for p in predictions if p["risk_level"] == "critical"),
        "high_count": sum(1 for p in predictions if p["risk_level"] == "high"),
        "predictions": predictions,
        "anomaly_summary": {
            "anomalies_detected": int((trained["anomaly_labels"] == -1).sum()),
            "total_observations": len(trained["anomaly_labels"]),
        },
        "cluster_summary": {
            "num_clusters": int(len(trained["cluster_centers"])),
            "cluster_sizes": [int((trained["cluster_labels"] == c).sum()) for c in range(len(trained["cluster_centers"]))],
        },
        "limitations": [
            "Risk scores are ML estimates from recorded retail data, not calibrated probabilities.",
            "Isolation Forest flags statistically atypical risk profiles, not confirmed issues.",
            "K-Means clusters group similar risk patterns for segmentation, not classification.",
            "SHAP explanations are available per-prediction via /risk/explain.",
        ],
    }


@app.post("/risk/explain")
def risk_explain(request: RiskPredictionRequest):
    if shap is None:
        return {
            "available": False,
            "reason": "SHAP library is not installed.",
            "explanations": [],
        }
    if len(request.features) < 5:
        return {
            "available": False,
            "reason": "At least 5 product feature records are required.",
            "explanations": [],
        }

    X, feature_columns = extract_risk_features(request.features)

    y = np.asarray([
        min(100, max(0, int(round(
            (max(0, -f.gross_profit) / max(f.revenue, 1.0)) * 40
            + (f.stock_holding_days / 90.0) * 25
            + (min(f.exception_count, 5) / 5.0) * 20
            + (max(0, -f.revenue_growth_percent) / 20.0) * 15
        )))) for f in request.features
    ], dtype=float)

    try:
        trained = train_risk_models(X, y, request.method)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))

    explanations = []
    for i in range(len(X)):
        explanation = explain_risk_with_shap(X, trained, feature_columns, i)
        if explanation is not None:
            explanation["product_id"] = request.features[i].product_id
            explanation["risk_score"] = compute_risk_score(X, trained, feature_columns)[i]["risk_score"]
            explanations.append(explanation)

    return {
        "available": True,
        "method": trained["model_name"],
        "shap_available": shap is not None,
        "total_explanations": len(explanations),
        "explanations": explanations,
        "limitations": [
            "SHAP values show feature contribution to the ML model's risk score.",
            "Positive SHAP values increase risk; negative values decrease it.",
            "Explanations are model-specific and not causal.",
        ],
    }
