import os
import json
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor, RandomForestClassifier, IsolationForest
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, r2_score, accuracy_score

ARTIFACTS_DIR = os.path.join(os.path.dirname(__file__), "artifacts")


def generate_demand_dataset(n_samples: int = 4500, seed: int = 42) -> pd.DataFrame:
    """Generate realistic multi-station historical EV charging demand records."""
    rng = np.random.default_rng(seed)
    station_ids = rng.integers(1, 9, size=n_samples)
    hours = rng.integers(0, 24, size=n_samples)
    days = rng.integers(0, 7, size=n_samples)
    is_weekend = (days >= 5).astype(int)
    temperature_c = rng.normal(28.0, 5.5, size=n_samples).clip(12.0, 44.0)
    charger_count = np.array([4 + (sid % 4) * 2 for sid in station_ids])

    # Station popularity profile (commercial hubs vs residential vs highway)
    station_bias = np.array([0.12, 0.18, 0.05, 0.22, 0.08, 0.15, -0.04, 0.10])[station_ids - 1]
    traffic_index = rng.uniform(0.2, 1.0, size=n_samples)

    # Bimodal EV demand curve: morning commute (8-11) & evening peak (17-21)
    morning_peak = 0.34 * np.exp(-0.5 * ((hours - 9.5) / 2.2) ** 2)
    evening_peak = 0.48 * np.exp(-0.5 * ((hours - 18.8) / 2.4) ** 2)
    midday_bump = 0.16 * np.exp(-0.5 * ((hours - 13.5) / 2.0) ** 2)
    weekend_shift = is_weekend * (0.12 * np.exp(-0.5 * ((hours - 14.0) / 3.5) ** 2) - 0.08 * morning_peak)
    temp_effect = 0.04 * np.maximum(0, (temperature_c - 32.0) / 10.0)

    occupancy = (
        0.12
        + station_bias
        + morning_peak
        + evening_peak
        + midday_bump
        + weekend_shift
        + 0.14 * traffic_index
        + temp_effect
        + rng.normal(0, 0.045, size=n_samples)
    ).clip(0.03, 0.99)

    return pd.DataFrame(
        {
            "station_id": station_ids,
            "hour": hours,
            "day_of_week": days,
            "is_weekend": is_weekend,
            "temperature_c": np.round(temperature_c, 2),
            "traffic_index": np.round(traffic_index, 3),
            "charger_count": charger_count,
            "occupancy_rate": np.round(occupancy, 4),
        }
    )


def generate_fault_dataset(n_samples: int = 3000, seed: int = 99) -> pd.DataFrame:
    """Generate charger electrical/thermal telemetry for predictive fault detection."""
    rng = np.random.default_rng(seed)

    n_healthy = int(n_samples * 0.65)
    n_warning = int(n_samples * 0.22)
    n_critical = n_samples - n_healthy - n_warning

    def make_block(count, v_mean, v_std, c_mean, c_std, t_mean, t_std, err_low, err_high, up_low, up_high, pf_low, pf_high, label):
        return pd.DataFrame(
            {
                "voltage_v": rng.normal(v_mean, v_std, count).clip(310, 480),
                "current_a": rng.normal(c_mean, c_std, count).clip(10, 160),
                "temperature_c": rng.normal(t_mean, t_std, count).clip(20, 95),
                "error_rate": rng.uniform(err_low, err_high, count),
                "uptime_hours": rng.uniform(up_low, up_high, count),
                "power_factor": rng.uniform(pf_low, pf_high, count),
                "fault_label": label,
            }
        )

    df_h = make_block(n_healthy, 400.0, 6.0, 72.0, 14.0, 36.0, 4.5, 0.001, 0.02, 50, 900, 0.96, 0.995, 0)
    df_w = make_block(n_warning, 386.0, 12.0, 88.0, 18.0, 54.0, 6.0, 0.025, 0.08, 800, 1800, 0.89, 0.955, 1)
    df_c = make_block(n_critical, 362.0, 22.0, 108.0, 24.0, 72.0, 8.0, 0.09, 0.30, 1400, 3200, 0.76, 0.89, 2)

    df = pd.concat([df_h, df_w, df_c], ignore_index=True).sample(frac=1.0, random_state=seed).reset_index(drop=True)
    return df


def train_and_save_models(artifacts_dir: str = ARTIFACTS_DIR) -> dict:
    """Train demand prediction, fault classification, and anomaly detection models."""
    os.makedirs(artifacts_dir, exist_ok=True)

    # 1. AI Demand Prediction Model (RandomForestRegressor)
    demand_df = generate_demand_dataset()
    demand_features = [
        "station_id",
        "hour",
        "day_of_week",
        "is_weekend",
        "temperature_c",
        "traffic_index",
        "charger_count",
    ]
    X_d = demand_df[demand_features]
    y_d = demand_df["occupancy_rate"]
    X_d_train, X_d_test, y_d_train, y_d_test = train_test_split(X_d, y_d, test_size=0.2, random_state=42)

    demand_model = RandomForestRegressor(n_estimators=120, max_depth=12, random_state=42, n_jobs=-1)
    demand_model.fit(X_d_train, y_d_train)
    y_d_pred = demand_model.predict(X_d_test)
    demand_mae = float(mean_absolute_error(y_d_test, y_d_pred))
    demand_r2 = float(r2_score(y_d_test, y_d_pred))

    # 2. Predictive Charger Fault Detection Classifier + Anomaly Detector
    fault_df = generate_fault_dataset()
    fault_features = [
        "voltage_v",
        "current_a",
        "temperature_c",
        "error_rate",
        "uptime_hours",
        "power_factor",
    ]
    X_f = fault_df[fault_features]
    y_f = fault_df["fault_label"]
    X_f_train, X_f_test, y_f_train, y_f_test = train_test_split(X_f, y_f, test_size=0.2, random_state=42)

    fault_model = RandomForestClassifier(n_estimators=120, max_depth=10, random_state=42, n_jobs=-1)
    fault_model.fit(X_f_train, y_f_train)
    fault_acc = float(accuracy_score(y_f_test, fault_model.predict(X_f_test)))

    healthy_only = fault_df[fault_df["fault_label"] == 0][fault_features]
    anomaly_model = IsolationForest(contamination=0.05, random_state=42)
    anomaly_model.fit(healthy_only)

    joblib.dump(demand_model, os.path.join(artifacts_dir, "demand_model.pkl"))
    joblib.dump(fault_model, os.path.join(artifacts_dir, "fault_model.pkl"))
    joblib.dump(anomaly_model, os.path.join(artifacts_dir, "anomaly_model.pkl"))

    metrics = {
        "demand_model": {
            "algorithm": "RandomForestRegressor",
            "features": demand_features,
            "mae": round(demand_mae, 4),
            "r2_score": round(demand_r2, 4),
            "training_samples": len(X_d_train),
        },
        "fault_model": {
            "algorithm": "RandomForestClassifier + IsolationForest",
            "features": fault_features,
            "accuracy": round(fault_acc, 4),
            "training_samples": len(X_f_train),
        },
    }
    with open(os.path.join(artifacts_dir, "metrics.json"), "w", encoding="utf-8") as fp:
        json.dump(metrics, fp, indent=2)

    return metrics


if __name__ == "__main__":
    summary = train_and_save_models()
    print("Trained ML models:", json.dumps(summary, indent=2))
