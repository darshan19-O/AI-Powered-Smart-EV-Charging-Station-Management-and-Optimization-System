import os
import sys
import tempfile
import pytest

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app import create_app


@pytest.fixture()
def client():
    db_fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(db_fd)
    app = create_app(
        {
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_path}",
        }
    )
    with app.test_client() as test_client:
        yield test_client
    try:
        os.remove(db_path)
    except OSError:
        pass


def login_token(client, email, password):
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return resp.get_json()["token"]


def test_health_and_ml_metrics(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["status"] == "ok"
    assert "demand_model" in data["ml_models"]
    assert data["ml_models"]["demand_model"]["r2_score"] > 0.75
    assert data["ml_models"]["fault_model"]["accuracy"] > 0.85


def test_stations_and_live_availability(client):
    resp = client.get("/api/stations")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["count"] >= 8
    first = data["stations"][0]
    assert "availability" in first
    assert "live_ai" in first
    assert "pricing" in first["live_ai"]


def test_ai_demand_and_renewable_optimization(client):
    d_resp = client.get("/api/ai/demand/1")
    assert d_resp.status_code == 200
    d_data = d_resp.get_json()
    assert len(d_data["forecast"]) == 24
    assert "peak_hour" in d_data["summary"]

    r_resp = client.get("/api/ai/renewable-optimization/1?required_kwh=25")
    assert r_resp.status_code == 200
    r_data = r_resp.get_json()
    assert len(r_data["recommended_windows"]) == 4
    assert len(r_data["hourly_schedule"]) == 24


def test_battery_aware_recommendation_and_route(client):
    resp = client.post(
        "/api/ai/recommend",
        json={
            "user_lat": 12.9716,
            "user_lon": 77.5946,
            "battery_pct": 18,
            "max_range_km": 320,
            "battery_capacity_kwh": 40.5,
            "preferred_connector": "CCS2",
            "dest_lat": 13.1986,
            "dest_lon": 77.7066,
        },
    )
    assert resp.status_code == 200
    data = resp.get_json()
    assert len(data["recommendations"]) >= 8
    assert data["route_plan"]["charging_stop_recommended"] is True
    assert len(data["route_plan"]["waypoints"]) == 3


def test_predictive_fault_detection(client):
    resp = client.get("/api/ai/fault-predictions")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["summary"]["critical"] >= 1
    assert data["summary"]["warning"] >= 1


def test_booking_flow_and_admin_guard(client):
    owner_token = login_token(client, "owner@evsmart.com", "owner123")
    headers = {"Authorization": f"Bearer {owner_token}"}

    # Owner cannot access admin overview
    admin_denied = client.get("/api/admin/overview", headers=headers)
    assert admin_denied.status_code == 403

    # Owner creates a booking on available charger 1 at station 1
    create_resp = client.post(
        "/api/bookings",
        headers=headers,
        json={"station_id": 1, "charger_id": 1, "duration_minutes": 40, "estimated_kwh": 20.0},
    )
    assert create_resp.status_code == 201
    booking_id = create_resp.get_json()["booking"]["id"]

    # Cancel booking
    cancel_resp = client.patch(f"/api/bookings/{booking_id}/cancel", headers=headers)
    assert cancel_resp.status_code == 200
    assert cancel_resp.get_json()["booking"]["status"] == "cancelled"

    # Admin can access overview, and cannot create user bookings
    admin_token = login_token(client, "admin@evsmart.com", "admin123")
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    ov = client.get("/api/admin/overview", headers=admin_headers)
    assert ov.status_code == 200
    assert ov.get_json()["kpis"]["total_stations"] >= 8
    admin_book_denied = client.post(
        "/api/bookings",
        headers=admin_headers,
        json={"station_id": 1, "charger_id": 1, "duration_minutes": 30, "estimated_kwh": 15.0},
    )
    assert admin_book_denied.status_code == 403
    admin_bookings = client.get("/api/bookings", headers=admin_headers)
    assert admin_bookings.status_code == 200
    assert any(b.get("user_name") for b in admin_bookings.get_json()["bookings"])
