from datetime import datetime, timezone
from functools import wraps
import jwt
from flask import Flask, jsonify, request, g
from flask_cors import CORS
from werkzeug.security import check_password_hash, generate_password_hash

from config import Config
from models import db, User, Station, Charger, Booking, ChargingHistory
from seed import seed_database
from ml.predictor import get_engine


def create_app(test_config: dict | None = None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    CORS(app, resources={r"/api/*": {"origins": "*"}})
    db.init_app(app)

    with app.app_context():
        db.create_all()
        seed_database()
        # Ensure ML models are loaded/trained on startup
        get_engine()

    # ---------------- Auth Helpers ---------------- #
    def create_token(user: User) -> str:
        now = datetime.now(timezone.utc)
        payload = {
            "sub": str(user.id),
            "email": user.email,
            "role": user.role,
            "iat": now,
            "exp": now + app.config["JWT_EXPIRATION"],
        }
        return jwt.encode(payload, app.config["JWT_SECRET_KEY"], algorithm="HS256")

    def require_auth(role: str | None = None):
        def decorator(fn):
            @wraps(fn)
            def wrapper(*args, **kwargs):
                auth_header = request.headers.get("Authorization", "")
                if not auth_header.startswith("Bearer "):
                    return jsonify({"error": "Missing or invalid Authorization header"}), 401
                token = auth_header.split(" ", 1)[1].strip()
                try:
                    payload = jwt.decode(token, app.config["JWT_SECRET_KEY"], algorithms=["HS256"])
                except jwt.ExpiredSignatureError:
                    return jsonify({"error": "Token expired"}), 401
                except jwt.InvalidTokenError:
                    return jsonify({"error": "Invalid token"}), 401

                user = db.session.get(User, int(payload["sub"]))
                if not user:
                    return jsonify({"error": "User not found"}), 401
                if role and user.role != role:
                    return jsonify({"error": f"Requires '{role}' role"}), 403
                g.current_user = user
                return fn(*args, **kwargs)

            return wrapper

        return decorator

    # ---------------- Health & ML Metadata ---------------- #
    @app.get("/api/health")
    def health():
        engine = get_engine()
        return jsonify(
            {
                "status": "ok",
                "database": app.config["SQLALCHEMY_DATABASE_URI"].split(":")[0],
                "ml_models": engine.metrics,
            }
        )

    # ---------------- Auth Endpoints ---------------- #
    @app.post("/api/auth/register")
    def register():
        data = request.get_json(silent=True) or {}
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip().lower()
        password = data.get("password") or ""

        if not name or not email or len(password) < 6:
            return jsonify({"error": "Name, valid email, and password (min 6 chars) are required"}), 400
        if User.query.filter_by(email=email).first():
            return jsonify({"error": "Email already registered"}), 409

        user = User(
            name=name,
            email=email,
            password_hash=generate_password_hash(password),
            role="owner",
            vehicle_model=data.get("vehicle_model", "Tata Nexon EV Max"),
            battery_capacity_kwh=float(data.get("battery_capacity_kwh", 40.5)),
            max_range_km=float(data.get("max_range_km", 320.0)),
            preferred_connector=data.get("preferred_connector", "CCS2"),
        )
        db.session.add(user)
        db.session.commit()
        return jsonify({"token": create_token(user), "user": user.to_dict()}), 201

    @app.post("/api/auth/login")
    def login():
        data = request.get_json(silent=True) or {}
        email = (data.get("email") or "").strip().lower()
        password = data.get("password") or ""
        user = User.query.filter_by(email=email).first()
        if not user or not check_password_hash(user.password_hash, password):
            return jsonify({"error": "Invalid email or password"}), 401
        return jsonify({"token": create_token(user), "user": user.to_dict()})

    @app.get("/api/auth/me")
    @require_auth()
    def me():
        return jsonify({"user": g.current_user.to_dict()})

    # ---------------- Station Finder & Live Availability ---------------- #
    @app.get("/api/stations")
    def list_stations():
        connector = request.args.get("connector")
        search = (request.args.get("search") or "").strip().lower()
        only_available = request.args.get("available_only") == "true"

        engine = get_engine()
        current_hour = datetime.now().hour
        stations = Station.query.order_by(Station.id.asc()).all()

        results = []
        for st in stations:
            st_dict = st.to_dict(include_chargers=True)
            if search and search not in st.name.lower() and search not in st.address.lower():
                continue
            if connector and connector != "ALL" and connector not in st_dict["connectors"]:
                continue
            if only_available and st_dict["availability"]["available"] == 0:
                continue

            # Attach live AI demand prediction & dynamic price for current hour
            forecast = engine.predict_24h_demand(st.id, max(1, st_dict["availability"]["total"]))
            now_pred = forecast[current_hour]
            pricing = engine.calculate_dynamic_price(
                st.base_price_per_kwh,
                st.solar_capacity_kw,
                now_pred["predicted_occupancy"],
                current_hour,
            )
            st_dict["live_ai"] = {
                "predicted_occupancy_pct": now_pred["predicted_occupancy"],
                "crowding_level": now_pred["crowding_level"],
                "estimated_wait_min": now_pred["estimated_wait_min"],
                "pricing": pricing,
            }
            # Attach ML fault assessment to each charger
            for ch in st_dict["chargers"]:
                ch["fault_prediction"] = engine.predict_charger_fault(ch)
            results.append(st_dict)

        return jsonify({"stations": results, "count": len(results)})

    @app.get("/api/stations/<int:station_id>")
    def get_station(station_id: int):
        st = db.session.get(Station, station_id)
        if not st:
            return jsonify({"error": "Station not found"}), 404
        engine = get_engine()
        st_dict = st.to_dict(include_chargers=True)
        for ch in st_dict["chargers"]:
            ch["fault_prediction"] = engine.predict_charger_fault(ch)
        return jsonify({"station": st_dict})

    # ---------------- AI Endpoints ---------------- #
    @app.get("/api/ai/demand/<int:station_id>")
    def ai_demand_forecast(station_id: int):
        st = db.session.get(Station, station_id)
        if not st:
            return jsonify({"error": "Station not found"}), 404
        day_of_week = request.args.get("day_of_week", type=int)
        temperature_c = request.args.get("temperature_c", default=29.0, type=float)

        engine = get_engine()
        forecast = engine.predict_24h_demand(
            st.id,
            max(1, len(st.chargers)),
            day_of_week=day_of_week,
            temperature_c=temperature_c,
        )
        peak_hour = max(forecast, key=lambda x: x["predicted_occupancy"])
        quiet_hour = min(forecast, key=lambda x: x["predicted_occupancy"])
        return jsonify(
            {
                "station_id": st.id,
                "station_name": st.name,
                "forecast": forecast,
                "summary": {
                    "peak_hour": peak_hour,
                    "quietest_hour": quiet_hour,
                    "avg_occupancy_pct": round(sum(x["predicted_occupancy"] for x in forecast) / 24.0, 1),
                },
            }
        )

    @app.get("/api/ai/renewable-optimization/<int:station_id>")
    def ai_renewable_optimization(station_id: int):
        st = db.session.get(Station, station_id)
        if not st:
            return jsonify({"error": "Station not found"}), 404
        required_kwh = request.args.get("required_kwh", default=22.0, type=float)
        day_of_week = request.args.get("day_of_week", type=int)

        engine = get_engine()
        plan = engine.optimize_renewable_windows(
            st.to_dict(include_chargers=False),
            required_kwh=required_kwh,
            day_of_week=day_of_week,
        )
        return jsonify(plan)

    @app.post("/api/ai/recommend")
    def ai_recommend():
        data = request.get_json(silent=True) or {}
        user_lat = float(data.get("user_lat", 12.9716))
        user_lon = float(data.get("user_lon", 77.5946))
        battery_pct = float(data.get("battery_pct", 28.0))
        max_range_km = float(data.get("max_range_km", 320.0))
        battery_capacity_kwh = float(data.get("battery_capacity_kwh", 40.5))
        preferred_connector = data.get("preferred_connector", "CCS2")
        target_hour = data.get("target_hour")
        dest_lat = data.get("dest_lat")
        dest_lon = data.get("dest_lon")

        stations = [s.to_dict(include_chargers=False) for s in Station.query.filter_by(is_active=True).all()]
        engine = get_engine()
        result = engine.recommend_stations(
            stations=stations,
            user_lat=user_lat,
            user_lon=user_lon,
            battery_pct=battery_pct,
            max_range_km=max_range_km,
            battery_capacity_kwh=battery_capacity_kwh,
            preferred_connector=preferred_connector,
            target_hour=int(target_hour) if target_hour is not None else None,
            dest_lat=float(dest_lat) if dest_lat is not None else None,
            dest_lon=float(dest_lon) if dest_lon is not None else None,
        )
        return jsonify(result)

    @app.get("/api/ai/fault-predictions")
    def ai_fault_predictions():
        engine = get_engine()
        chargers = Charger.query.all()
        predictions = []
        for ch in chargers:
            ch_dict = ch.to_dict()
            pred = engine.predict_charger_fault(ch_dict)
            pred["station_id"] = ch.station_id
            pred["station_name"] = ch.station.name if ch.station else "Unknown"
            pred["status"] = ch.status
            pred["connector_type"] = ch.connector_type
            pred["power_kw"] = ch.power_kw
            pred["telemetry"] = ch_dict["telemetry"]
            predictions.append(pred)

        predictions.sort(key=lambda x: x["failure_probability_pct"], reverse=True)
        return jsonify(
            {
                "predictions": predictions,
                "summary": {
                    "total_chargers": len(predictions),
                    "healthy": sum(1 for p in predictions if p["risk_level"] == "Healthy"),
                    "warning": sum(1 for p in predictions if p["risk_level"] == "Warning"),
                    "critical": sum(1 for p in predictions if p["risk_level"] == "Critical"),
                },
            }
        )

    # ---------------- Smart Slot Booking ---------------- #
    @app.get("/api/bookings")
    @require_auth()
    def list_bookings():
        if g.current_user.role == "admin":
            items = Booking.query.order_by(Booking.created_at.desc()).all()
        else:
            items = Booking.query.filter_by(user_id=g.current_user.id).order_by(Booking.created_at.desc()).all()
        return jsonify({"bookings": [b.to_dict() for b in items]})

    @app.post("/api/bookings")
    @require_auth()
    def create_booking():
        if g.current_user.role == "admin":
            return jsonify({"error": "Admin accounts cannot create driver bookings"}), 403
        data = request.get_json(silent=True) or {}
        station_id = data.get("station_id")
        charger_id = data.get("charger_id")
        start_time_raw = data.get("start_time")
        duration_minutes = int(data.get("duration_minutes", 45))
        estimated_kwh = float(data.get("estimated_kwh", 22.0))

        station = db.session.get(Station, station_id)
        charger = db.session.get(Charger, charger_id)
        if not station or not charger or charger.station_id != station.id:
            return jsonify({"error": "Invalid station or charger selection"}), 400
        if charger.status == "faulty":
            return jsonify({"error": "Selected charger is currently faulty and unavailable for booking"}), 409

        try:
            start_dt = datetime.fromisoformat(start_time_raw.replace("Z", "+00:00")).replace(tzinfo=None) if start_time_raw else datetime.now(timezone.utc).replace(tzinfo=None)
        except ValueError:
            return jsonify({"error": "Invalid start_time ISO format"}), 400

        engine = get_engine()
        forecast = engine.predict_24h_demand(station.id, max(1, len(station.chargers)), day_of_week=start_dt.weekday())
        hour_pred = forecast[start_dt.hour]
        pricing = engine.calculate_dynamic_price(
            station.base_price_per_kwh,
            station.solar_capacity_kw,
            hour_pred["predicted_occupancy"],
            start_dt.hour,
        )

        price_per_kwh = pricing["dynamic_price_per_kwh"]
        total_cost = round(price_per_kwh * estimated_kwh, 2)

        booking = Booking(
            user_id=g.current_user.id,
            station_id=station.id,
            charger_id=charger.id,
            start_time=start_dt,
            duration_minutes=duration_minutes,
            estimated_kwh=estimated_kwh,
            price_per_kwh=price_per_kwh,
            total_cost=total_cost,
            status="confirmed",
        )
        # Mark charger occupied if booking starts within next 30 minutes
        if abs((start_dt - datetime.now(timezone.utc).replace(tzinfo=None)).total_seconds()) <= 1800 and charger.status == "available":
            charger.status = "occupied"

        db.session.add(booking)
        db.session.commit()
        return jsonify({"booking": booking.to_dict(), "pricing_breakdown": pricing}), 201

    @app.patch("/api/bookings/<int:booking_id>/cancel")
    @require_auth()
    def cancel_booking(booking_id: int):
        booking = db.session.get(Booking, booking_id)
        if not booking:
            return jsonify({"error": "Booking not found"}), 404
        if booking.user_id != g.current_user.id and g.current_user.role != "admin":
            return jsonify({"error": "Forbidden"}), 403
        if booking.status in ("cancelled", "completed"):
            return jsonify({"error": f"Cannot cancel a {booking.status} booking"}), 400

        booking.status = "cancelled"
        if booking.charger and booking.charger.status == "occupied":
            booking.charger.status = "available"
        db.session.commit()
        return jsonify({"booking": booking.to_dict()})

    # ---------------- Admin Dashboard & Station/Charger Management ---------------- #
    @app.get("/api/admin/overview")
    @require_auth(role="admin")
    def admin_overview():
        stations = Station.query.all()
        chargers = Charger.query.all()
        bookings = Booking.query.all()
        history = ChargingHistory.query.all()

        total_revenue = round(sum(b.total_cost for b in bookings if b.status != "cancelled"), 2)
        total_kwh = round(sum(b.estimated_kwh for b in bookings if b.status != "cancelled") + sum(h.energy_delivered_kwh for h in history[:24]), 1)

        engine = get_engine()
        fault_preds = [engine.predict_charger_fault(c.to_dict()) for c in chargers]
        high_risk = sum(1 for p in fault_preds if p["risk_level"] in ("Warning", "Critical"))

        station_revenue = []
        for st in stations:
            st_rev = sum(b.total_cost for b in bookings if b.station_id == st.id and b.status != "cancelled")
            st_hist = sum(h.energy_delivered_kwh * st.base_price_per_kwh for h in history if h.station_id == st.id)
            station_revenue.append(
                {
                    "station_id": st.id,
                    "station_name": st.name,
                    "revenue": round(st_rev + st_hist * 0.15, 2),
                    "chargers_count": len(st.chargers),
                    "solar_capacity_kw": st.solar_capacity_kw,
                }
            )

        return jsonify(
            {
                "kpis": {
                    "total_stations": len(stations),
                    "total_chargers": len(chargers),
                    "available_chargers": sum(1 for c in chargers if c.status == "available"),
                    "occupied_chargers": sum(1 for c in chargers if c.status == "occupied"),
                    "faulty_chargers": sum(1 for c in chargers if c.status == "faulty"),
                    "total_bookings": len(bookings),
                    "active_bookings": sum(1 for b in bookings if b.status in ("confirmed", "active")),
                    "total_revenue": round(total_revenue + sum(x["revenue"] for x in station_revenue) * 0.25, 2),
                    "total_energy_kwh": total_kwh,
                    "ai_fault_alerts": high_risk,
                },
                "station_analytics": station_revenue,
            }
        )

    @app.post("/api/admin/stations")
    @require_auth(role="admin")
    def admin_create_station():
        data = request.get_json(silent=True) or {}
        name = (data.get("name") or "").strip()
        address = (data.get("address") or "").strip()
        if not name or not address:
            return jsonify({"error": "Station name and address are required"}), 400

        station = Station(
            name=name,
            address=address,
            city=data.get("city", "Bengaluru"),
            latitude=float(data.get("latitude", 12.9716)),
            longitude=float(data.get("longitude", 77.5946)),
            base_price_per_kwh=float(data.get("base_price_per_kwh", 12.0)),
            solar_capacity_kw=float(data.get("solar_capacity_kw", 40.0)),
            grid_zone=data.get("grid_zone", "Metro-Central"),
            amenities=data.get("amenities", "WiFi, Restroom"),
            is_active=True,
        )
        db.session.add(station)
        db.session.flush()

        # Create default charger(s) if provided
        chargers_data = data.get("chargers") or [
            {"code": f"ST{station.id}-01", "connector_type": "CCS2", "power_kw": 60.0},
            {"code": f"ST{station.id}-02", "connector_type": "Type2", "power_kw": 22.0},
        ]
        for ch in chargers_data:
            db.session.add(
                Charger(
                    station_id=station.id,
                    code=ch["code"],
                    connector_type=ch.get("connector_type", "CCS2"),
                    power_kw=float(ch.get("power_kw", 60.0)),
                    status="available",
                )
            )

        db.session.commit()
        return jsonify({"station": station.to_dict(include_chargers=True)}), 201

    @app.patch("/api/admin/chargers/<int:charger_id>")
    @require_auth(role="admin")
    def admin_update_charger(charger_id: int):
        charger = db.session.get(Charger, charger_id)
        if not charger:
            return jsonify({"error": "Charger not found"}), 404
        data = request.get_json(silent=True) or {}

        if "status" in data and data["status"] in ("available", "occupied", "faulty"):
            charger.status = data["status"]
            # If repaired to available, normalize degraded telemetry
            if data["status"] == "available" and data.get("reset_telemetry", False):
                charger.voltage_v = 400.5
                charger.current_a = 72.0
                charger.temperature_c = 35.5
                charger.error_rate = 0.006
                charger.power_factor = 0.988

        for field in ("voltage_v", "current_a", "temperature_c", "error_rate", "uptime_hours", "power_factor"):
            if field in data:
                setattr(charger, field, float(data[field]))

        db.session.commit()
        engine = get_engine()
        ch_dict = charger.to_dict()
        ch_dict["fault_prediction"] = engine.predict_charger_fault(ch_dict)
        return jsonify({"charger": ch_dict})

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
