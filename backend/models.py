from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(160), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(32), nullable=False, default="owner")  # owner | admin
    vehicle_model = db.Column(db.String(120), default="Tata Nexon EV Max")
    battery_capacity_kwh = db.Column(db.Float, default=40.5)
    max_range_km = db.Column(db.Float, default=320.0)
    preferred_connector = db.Column(db.String(32), default="CCS2")
    created_at = db.Column(db.DateTime, default=utcnow)

    bookings = db.relationship("Booking", backref="user", lazy=True)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "vehicle_model": self.vehicle_model,
            "battery_capacity_kwh": self.battery_capacity_kwh,
            "max_range_km": self.max_range_km,
            "preferred_connector": self.preferred_connector,
        }


class Station(db.Model):
    __tablename__ = "stations"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(160), nullable=False)
    address = db.Column(db.String(255), nullable=False)
    city = db.Column(db.String(80), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    base_price_per_kwh = db.Column(db.Float, nullable=False, default=12.0)
    solar_capacity_kw = db.Column(db.Float, nullable=False, default=30.0)
    grid_zone = db.Column(db.String(64), default="Metro-Central")
    amenities = db.Column(db.String(255), default="WiFi, Cafe, Restroom")
    is_active = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=utcnow)

    chargers = db.relationship("Charger", backref="station", lazy=True, cascade="all, delete-orphan")
    bookings = db.relationship("Booking", backref="station", lazy=True, cascade="all, delete-orphan")

    def to_dict(self, include_chargers=True):
        chargers_list = self.chargers if include_chargers else []
        available = sum(1 for c in self.chargers if c.status == "available")
        occupied = sum(1 for c in self.chargers if c.status == "occupied")
        faulty = sum(1 for c in self.chargers if c.status == "faulty")
        connectors = sorted({c.connector_type for c in self.chargers})
        max_power = max((c.power_kw for c in self.chargers), default=0.0)
        data = {
            "id": self.id,
            "name": self.name,
            "address": self.address,
            "city": self.city,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "base_price_per_kwh": self.base_price_per_kwh,
            "solar_capacity_kw": self.solar_capacity_kw,
            "grid_zone": self.grid_zone,
            "amenities": [a.strip() for a in (self.amenities or "").split(",") if a.strip()],
            "is_active": self.is_active,
            "availability": {
                "total": len(self.chargers),
                "available": available,
                "occupied": occupied,
                "faulty": faulty,
            },
            "connectors": connectors,
            "max_power_kw": max_power,
        }
        if include_chargers:
            data["chargers"] = [c.to_dict() for c in chargers_list]
        return data


class Charger(db.Model):
    __tablename__ = "chargers"

    id = db.Column(db.Integer, primary_key=True)
    station_id = db.Column(db.Integer, db.ForeignKey("stations.id"), nullable=False)
    code = db.Column(db.String(40), nullable=False)
    connector_type = db.Column(db.String(32), nullable=False)  # CCS2, Type2, CHAdeMO
    power_kw = db.Column(db.Float, nullable=False)
    status = db.Column(db.String(32), nullable=False, default="available")  # available | occupied | faulty
    voltage_v = db.Column(db.Float, default=400.0)
    current_a = db.Column(db.Float, default=75.0)
    temperature_c = db.Column(db.Float, default=36.0)
    error_rate = db.Column(db.Float, default=0.01)
    uptime_hours = db.Column(db.Float, default=420.0)
    power_factor = db.Column(db.Float, default=0.98)

    def to_dict(self):
        return {
            "id": self.id,
            "station_id": self.station_id,
            "code": self.code,
            "connector_type": self.connector_type,
            "power_kw": self.power_kw,
            "status": self.status,
            "telemetry": {
                "voltage_v": round(self.voltage_v, 1),
                "current_a": round(self.current_a, 1),
                "temperature_c": round(self.temperature_c, 1),
                "error_rate": round(self.error_rate, 4),
                "uptime_hours": round(self.uptime_hours, 1),
                "power_factor": round(self.power_factor, 3),
            },
        }


class Booking(db.Model):
    __tablename__ = "bookings"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    station_id = db.Column(db.Integer, db.ForeignKey("stations.id"), nullable=False)
    charger_id = db.Column(db.Integer, db.ForeignKey("chargers.id"), nullable=False)
    start_time = db.Column(db.DateTime, nullable=False)
    duration_minutes = db.Column(db.Integer, nullable=False, default=45)
    estimated_kwh = db.Column(db.Float, nullable=False, default=22.0)
    price_per_kwh = db.Column(db.Float, nullable=False)
    total_cost = db.Column(db.Float, nullable=False)
    status = db.Column(db.String(32), nullable=False, default="confirmed")  # confirmed | active | completed | cancelled
    created_at = db.Column(db.DateTime, default=utcnow)

    charger = db.relationship("Charger", lazy=True)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "user_name": self.user.name if self.user else None,
            "user_email": self.user.email if self.user else None,
            "vehicle_model": self.user.vehicle_model if self.user else None,
            "station_id": self.station_id,
            "station_name": self.station.name if self.station else None,
            "charger_id": self.charger_id,
            "charger_code": self.charger.code if self.charger else None,
            "connector_type": self.charger.connector_type if self.charger else None,
            "start_time": self.start_time.isoformat(),
            "duration_minutes": self.duration_minutes,
            "estimated_kwh": round(self.estimated_kwh, 2),
            "price_per_kwh": round(self.price_per_kwh, 2),
            "total_cost": round(self.total_cost, 2),
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ChargingHistory(db.Model):
    __tablename__ = "charging_history"

    id = db.Column(db.Integer, primary_key=True)
    station_id = db.Column(db.Integer, db.ForeignKey("stations.id"), nullable=False)
    timestamp = db.Column(db.DateTime, nullable=False)
    hour_of_day = db.Column(db.Integer, nullable=False)
    day_of_week = db.Column(db.Integer, nullable=False)
    occupancy_rate = db.Column(db.Float, nullable=False)
    sessions_count = db.Column(db.Integer, nullable=False)
    energy_delivered_kwh = db.Column(db.Float, nullable=False)
    solar_generation_kw = db.Column(db.Float, nullable=False)
    grid_demand_index = db.Column(db.Float, nullable=False)
    temperature_c = db.Column(db.Float, nullable=False)
