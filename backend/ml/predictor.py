import json
import math
import os
from datetime import datetime
import joblib
import numpy as np
import pandas as pd

from ml.train_models import ARTIFACTS_DIR, train_and_save_models


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance in kilometers between two lat/lon coordinates."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def solar_generation_kw(hour: int, solar_capacity_kw: float) -> float:
    """Simulate realistic solar PV output curve peaking between 11:00 and 14:00."""
    if hour < 6 or hour > 19:
        return 0.0
    curve = math.exp(-0.5 * ((hour - 12.5) / 2.6) ** 2)
    return round(solar_capacity_kw * 0.92 * curve, 2)


class EVIntelligenceEngine:
    def __init__(self, artifacts_dir: str = ARTIFACTS_DIR):
        self.artifacts_dir = artifacts_dir
        self.demand_model = None
        self.fault_model = None
        self.anomaly_model = None
        self.metrics = {}
        self.ensure_loaded()

    def ensure_loaded(self):
        demand_path = os.path.join(self.artifacts_dir, "demand_model.pkl")
        fault_path = os.path.join(self.artifacts_dir, "fault_model.pkl")
        anomaly_path = os.path.join(self.artifacts_dir, "anomaly_model.pkl")
        metrics_path = os.path.join(self.artifacts_dir, "metrics.json")

        if not (os.path.exists(demand_path) and os.path.exists(fault_path) and os.path.exists(anomaly_path)):
            self.metrics = train_and_save_models(self.artifacts_dir)
        elif os.path.exists(metrics_path):
            with open(metrics_path, "r", encoding="utf-8") as fp:
                self.metrics = json.load(fp)

        self.demand_model = joblib.load(demand_path)
        self.fault_model = joblib.load(fault_path)
        self.anomaly_model = joblib.load(anomaly_path)

    # 1. AI-Based Charging Demand Prediction
    def predict_24h_demand(
        self,
        station_id: int,
        charger_count: int,
        day_of_week: int | None = None,
        temperature_c: float = 29.0,
    ) -> list[dict]:
        if day_of_week is None:
            day_of_week = datetime.now().weekday()
        is_weekend = 1 if day_of_week >= 5 else 0
        # Map arbitrary DB station_id into trained station profile space [1..8]
        profile_id = ((station_id - 1) % 8) + 1

        rows = []
        for h in range(24):
            # Realistic traffic index proxy by hour
            traffic = 0.35 + 0.45 * math.exp(-0.5 * ((h - 9) / 2.5) ** 2) + 0.50 * math.exp(-0.5 * ((h - 18.5) / 2.5) ** 2)
            rows.append(
                {
                    "station_id": profile_id,
                    "hour": h,
                    "day_of_week": day_of_week,
                    "is_weekend": is_weekend,
                    "temperature_c": temperature_c,
                    "traffic_index": round(min(traffic, 1.0), 3),
                    "charger_count": max(2, charger_count),
                }
            )

        df = pd.DataFrame(rows)
        preds = self.demand_model.predict(df).clip(0.03, 0.99)

        forecast = []
        for h, occ in enumerate(preds):
            occ_val = float(round(occ, 3))
            if occ_val >= 0.75:
                level = "Peak"
            elif occ_val >= 0.55:
                level = "High"
            elif occ_val >= 0.35:
                level = "Moderate"
            else:
                level = "Low"
            forecast.append(
                {
                    "hour": h,
                    "label": f"{h:02d}:00",
                    "predicted_occupancy": round(occ_val * 100, 1),
                    "crowding_level": level,
                    "estimated_wait_min": int(max(0, (occ_val - 0.55) * 45)),
                }
            )
        return forecast

    # 2. Intelligent Dynamic Pricing
    def calculate_dynamic_price(
        self,
        base_price_per_kwh: float,
        solar_capacity_kw: float,
        predicted_occupancy_pct: float,
        hour: int,
    ) -> dict:
        occ_ratio = predicted_occupancy_pct / 100.0
        # Demand surge factor: 0.85x in quiet periods up to 1.45x during peak crowding
        demand_multiplier = 0.85 + 0.60 * occ_ratio

        # Time-of-use grid tariff
        if 17 <= hour <= 22:
            tou_factor = 1.15
            tou_label = "Peak Grid Tariff"
        elif 0 <= hour <= 5:
            tou_factor = 0.82
            tou_label = "Off-Peak Night Tariff"
        else:
            tou_factor = 1.00
            tou_label = "Standard Tariff"

        # Renewable solar discount when solar surplus is high
        solar_kw = solar_generation_kw(hour, solar_capacity_kw)
        solar_ratio = (solar_kw / solar_capacity_kw) if solar_capacity_kw > 0 else 0.0
        solar_discount = round(0.16 * solar_ratio, 3)

        effective_multiplier = max(0.70, demand_multiplier * tou_factor * (1.0 - solar_discount))
        dynamic_price = round(base_price_per_kwh * effective_multiplier, 2)

        return {
            "base_price_per_kwh": round(base_price_per_kwh, 2),
            "dynamic_price_per_kwh": dynamic_price,
            "demand_multiplier": round(demand_multiplier, 2),
            "tou_factor": tou_factor,
            "tou_label": tou_label,
            "solar_generation_kw": solar_kw,
            "solar_discount_pct": round(solar_discount * 100, 1),
            "surge_pct": round((effective_multiplier - 1.0) * 100, 1),
        }

    # 3. Renewable Energy-Based Charging Optimization
    def optimize_renewable_windows(
        self,
        station: dict,
        required_kwh: float = 20.0,
        day_of_week: int | None = None,
    ) -> dict:
        forecast = self.predict_24h_demand(
            station["id"],
            station["availability"]["total"],
            day_of_week=day_of_week,
        )
        solar_cap = station["solar_capacity_kw"]
        base_price = station["base_price_per_kwh"]
        max_power = max(22.0, station.get("max_power_kw", 50.0))
        charge_minutes = int(round((required_kwh / max_power) * 60))

        hourly_plan = []
        for item in forecast:
            h = item["hour"]
            occ_pct = item["predicted_occupancy"]
            pricing = self.calculate_dynamic_price(base_price, solar_cap, occ_pct, h)
            solar_kw = pricing["solar_generation_kw"]
            solar_share = min(100.0, round((solar_kw / max(1.0, solar_cap)) * 100, 1))
            # Composite green + savings score (higher is better)
            clean_score = round(
                0.50 * solar_share + 0.35 * (100.0 - occ_pct) + 0.15 * max(0.0, (1.4 - pricing["dynamic_price_per_kwh"] / base_price) * 100),
                1,
            )
            hourly_plan.append(
                {
                    "hour": h,
                    "label": item["label"],
                    "predicted_occupancy_pct": occ_pct,
                    "crowding_level": item["crowding_level"],
                    "solar_kw": solar_kw,
                    "solar_share_pct": solar_share,
                    "dynamic_price_per_kwh": pricing["dynamic_price_per_kwh"],
                    "estimated_session_cost": round(pricing["dynamic_price_per_kwh"] * required_kwh, 2),
                    "green_optimization_score": clean_score,
                }
            )

        best_windows = sorted(hourly_plan, key=lambda x: x["green_optimization_score"], reverse=True)[:4]
        peak_price = max(x["dynamic_price_per_kwh"] for x in hourly_plan)
        best_price = best_windows[0]["dynamic_price_per_kwh"]
        potential_savings = round((peak_price - best_price) * required_kwh, 2)

        return {
            "station_id": station["id"],
            "station_name": station["name"],
            "required_kwh": required_kwh,
            "estimated_charge_minutes": charge_minutes,
            "potential_savings": max(0.0, potential_savings),
            "recommended_windows": best_windows,
            "hourly_schedule": hourly_plan,
        }

    # 4. Battery-Aware Station Recommendation & Optimal Route Recommendation
    def recommend_stations(
        self,
        stations: list[dict],
        user_lat: float,
        user_lon: float,
        battery_pct: float,
        max_range_km: float,
        battery_capacity_kwh: float,
        preferred_connector: str = "CCS2",
        target_hour: int | None = None,
        dest_lat: float | None = None,
        dest_lon: float | None = None,
    ) -> dict:
        if target_hour is None:
            target_hour = datetime.now().hour

        remaining_range_km = max_range_km * (battery_pct / 100.0)
        safe_range_km = remaining_range_km * 0.85  # 15% safety reserve
        kwh_needed_to_80 = max(5.0, battery_capacity_kwh * max(0.0, 0.80 - battery_pct / 100.0))

        direct_trip_km = None
        needs_charging_stop = False
        if dest_lat is not None and dest_lon is not None:
            direct_trip_km = round(haversine_km(user_lat, user_lon, dest_lat, dest_lon), 2)
            needs_charging_stop = direct_trip_km > safe_range_km

        recommendations = []
        for st in stations:
            if not st.get("is_active", True):
                continue
            dist_km = haversine_km(user_lat, user_lon, st["latitude"], st["longitude"])
            reachable = dist_km <= safe_range_km or (dist_km <= remaining_range_km and battery_pct > 5)

            connectors = st.get("connectors", [])
            connector_match = preferred_connector in connectors or preferred_connector == "ANY"
            avail_chargers = st["availability"]["available"]
            total_chargers = max(1, st["availability"]["total"])

            forecast = self.predict_24h_demand(st["id"], total_chargers)
            hour_pred = forecast[target_hour % 24]
            pricing = self.calculate_dynamic_price(
                st["base_price_per_kwh"],
                st["solar_capacity_kw"],
                hour_pred["predicted_occupancy"],
                target_hour,
            )

            detour_km = 0.0
            total_route_km = dist_km
            if dest_lat is not None and dest_lon is not None:
                leg2_km = haversine_km(st["latitude"], st["longitude"], dest_lat, dest_lon)
                total_route_km = dist_km + leg2_km
                detour_km = max(0.0, total_route_km - (direct_trip_km or 0.0))

            # Score components (0..100)
            avail_score = (avail_chargers / total_chargers) * 100.0
            dist_score = max(0.0, 100.0 - dist_km * 2.2)
            detour_score = max(0.0, 100.0 - detour_km * 3.0) if dest_lat is not None else dist_score
            price_score = max(0.0, 100.0 - (pricing["dynamic_price_per_kwh"] - 8.0) * 5.0)
            demand_score = 100.0 - hour_pred["predicted_occupancy"]
            compat_bonus = 20.0 if connector_match else -35.0
            reach_bonus = 15.0 if reachable else -60.0

            overall_score = round(
                max(
                    0.0,
                    min(
                        100.0,
                        0.26 * avail_score
                        + 0.24 * detour_score
                        + 0.20 * demand_score
                        + 0.15 * price_score
                        + 0.15 * dist_score
                        + compat_bonus
                        + reach_bonus,
                    ),
                ),
                1,
            )

            charge_power = max(22.0, st.get("max_power_kw", 50.0))
            est_charge_min = int(round((kwh_needed_to_80 / charge_power) * 60))
            est_cost = round(kwh_needed_to_80 * pricing["dynamic_price_per_kwh"], 2)

            recommendations.append(
                {
                    "station": st,
                    "distance_km": round(dist_km, 2),
                    "detour_km": round(detour_km, 2),
                    "total_route_km": round(total_route_km, 2),
                    "reachable_now": reachable,
                    "connector_compatible": connector_match,
                    "predicted_occupancy_pct": hour_pred["predicted_occupancy"],
                    "crowding_level": hour_pred["crowding_level"],
                    "estimated_wait_min": hour_pred["estimated_wait_min"],
                    "dynamic_price_per_kwh": pricing["dynamic_price_per_kwh"],
                    "solar_discount_pct": pricing["solar_discount_pct"],
                    "estimated_charge_minutes": est_charge_min,
                    "estimated_charge_cost": est_cost,
                    "ai_suitability_score": overall_score,
                }
            )

        recommendations.sort(key=lambda r: (r["reachable_now"], r["connector_compatible"], r["ai_suitability_score"]), reverse=True)

        # Build optimal route plan if destination was supplied
        route_plan = None
        if dest_lat is not None and dest_lon is not None:
            best_stop = next((r for r in recommendations if r["reachable_now"] and r["connector_compatible"]), None)
            if not best_stop and recommendations:
                best_stop = recommendations[0]

            waypoints = [{"label": "Origin", "lat": user_lat, "lon": user_lon}]
            if (needs_charging_stop or battery_pct < 35) and best_stop:
                waypoints.append(
                    {
                        "label": f"Charge: {best_stop['station']['name']}",
                        "lat": best_stop["station"]["latitude"],
                        "lon": best_stop["station"]["longitude"],
                        "station_id": best_stop["station"]["id"],
                    }
                )
            waypoints.append({"label": "Destination", "lat": dest_lat, "lon": dest_lon})

            route_plan = {
                "direct_distance_km": direct_trip_km,
                "remaining_range_km": round(remaining_range_km, 1),
                "safe_range_km": round(safe_range_km, 1),
                "charging_stop_recommended": bool(needs_charging_stop or battery_pct < 35),
                "recommended_stop": best_stop,
                "waypoints": waypoints,
            }

        return {
            "vehicle_status": {
                "battery_pct": battery_pct,
                "remaining_range_km": round(remaining_range_km, 1),
                "safe_range_km": round(safe_range_km, 1),
                "kwh_to_80_pct": round(kwh_needed_to_80, 2),
                "preferred_connector": preferred_connector,
            },
            "route_plan": route_plan,
            "recommendations": recommendations,
        }

    # 5. Predictive Charger Fault Detection
    def predict_charger_fault(self, charger_dict: dict) -> dict:
        tel = charger_dict.get("telemetry", charger_dict)
        features = pd.DataFrame(
            [
                {
                    "voltage_v": float(tel.get("voltage_v", 400.0)),
                    "current_a": float(tel.get("current_a", 75.0)),
                    "temperature_c": float(tel.get("temperature_c", 36.0)),
                    "error_rate": float(tel.get("error_rate", 0.01)),
                    "uptime_hours": float(tel.get("uptime_hours", 400.0)),
                    "power_factor": float(tel.get("power_factor", 0.98)),
                }
            ]
        )

        probs = self.fault_model.predict_proba(features)[0]
        pred_class = int(np.argmax(probs))
        anomaly_flag = int(self.anomaly_model.predict(features)[0])  # -1 anomaly, 1 normal

        labels = {0: "Healthy", 1: "Warning", 2: "Critical"}
        risk_label = labels[pred_class]
        failure_probability = round(float((probs[1] * 0.55 + probs[2] * 1.0) * 100), 1)

        reasons = []
        if features["temperature_c"].iloc[0] >= 55:
            reasons.append(f"High thermal load ({features['temperature_c'].iloc[0]:.1f}°C)")
        if features["voltage_v"].iloc[0] < 380 or features["voltage_v"].iloc[0] > 430:
            reasons.append(f"Voltage drift ({features['voltage_v'].iloc[0]:.1f}V)")
        if features["error_rate"].iloc[0] >= 0.04:
            reasons.append(f"Elevated session error rate ({features['error_rate'].iloc[0]*100:.1f}%)")
        if features["power_factor"].iloc[0] < 0.92:
            reasons.append(f"Low power factor ({features['power_factor'].iloc[0]:.2f})")
        if anomaly_flag == -1 and not reasons:
            reasons.append("Multivariate telemetry anomaly detected by IsolationForest")
        if not reasons:
            reasons.append("All electrical and thermal parameters nominal")

        return {
            "charger_id": charger_dict.get("id"),
            "code": charger_dict.get("code"),
            "risk_level": risk_label,
            "failure_probability_pct": failure_probability,
            "is_anomaly": anomaly_flag == -1,
            "reasons": reasons,
        }


_engine_instance: EVIntelligenceEngine | None = None


def get_engine() -> EVIntelligenceEngine:
    global _engine_instance
    if _engine_instance is None:
        _engine_instance = EVIntelligenceEngine()
    return _engine_instance
