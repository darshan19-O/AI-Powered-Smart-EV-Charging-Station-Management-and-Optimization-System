from datetime import datetime, timedelta, timezone
from werkzeug.security import generate_password_hash
from models import db, User, Station, Charger, Booking, ChargingHistory
import random


def seed_database():
    if User.query.first():
        return

    # 1. Demo Users (EV Owner & Station Admin)
    owner = User(
        name="Aarav Sharma",
        email="owner@evsmart.com",
        password_hash=generate_password_hash("owner123"),
        role="owner",
        vehicle_model="Tata Nexon EV Max",
        battery_capacity_kwh=40.5,
        max_range_km=320.0,
        preferred_connector="CCS2",
    )
    admin = User(
        name="Priya Nair (Grid Admin)",
        email="admin@evsmart.com",
        password_hash=generate_password_hash("admin123"),
        role="admin",
        vehicle_model="MG ZS EV",
        battery_capacity_kwh=50.3,
        max_range_km=410.0,
        preferred_connector="CCS2",
    )
    db.session.add_all([owner, admin])
    db.session.flush()

    # 2. Charging Stations across Bengaluru metro corridor (OpenStreetMap friendly coords)
    stations_spec = [
        {
            "name": "VoltHub Indiranagar Solar Plaza",
            "address": "100 Feet Road, Indiranagar",
            "city": "Bengaluru",
            "latitude": 12.9784,
            "longitude": 77.6408,
            "base_price_per_kwh": 12.5,
            "solar_capacity_kw": 65.0,
            "grid_zone": "East-Metro",
            "amenities": "Solar Canopy, Cafe, High-Speed WiFi, Lounge",
            "chargers": [
                ("IND-01", "CCS2", 60.0, "available", 401.2, 74.0, 35.4, 0.008, 340, 0.985),
                ("IND-02", "CCS2", 120.0, "occupied", 398.5, 112.0, 42.1, 0.012, 510, 0.978),
                ("IND-03", "Type2", 22.0, "available", 400.0, 32.0, 33.0, 0.005, 290, 0.990),
                ("IND-04", "CHAdeMO", 50.0, "available", 395.0, 68.0, 52.5, 0.042, 1180, 0.925),
            ],
        },
        {
            "name": "EcoCharge Koramangala Hub",
            "address": "80 Feet Road, 4th Block Koramangala",
            "city": "Bengaluru",
            "latitude": 12.9352,
            "longitude": 77.6245,
            "base_price_per_kwh": 13.0,
            "solar_capacity_kw": 45.0,
            "grid_zone": "South-Core",
            "amenities": "24/7 Security, Restroom, EV Wash",
            "chargers": [
                ("KOR-01", "CCS2", 120.0, "occupied", 399.1, 118.0, 40.5, 0.010, 420, 0.980),
                ("KOR-02", "CCS2", 60.0, "available", 402.0, 70.0, 34.8, 0.006, 260, 0.988),
                ("KOR-03", "Type2", 22.0, "faulty", 352.0, 108.0, 76.2, 0.165, 2150, 0.810),
                ("KOR-04", "CCS2", 60.0, "available", 400.8, 73.5, 36.2, 0.009, 390, 0.982),
            ],
        },
        {
            "name": "GridSmart Whitefield Tech Park",
            "address": "ITPL Main Road, Whitefield",
            "city": "Bengaluru",
            "latitude": 12.9850,
            "longitude": 77.7366,
            "base_price_per_kwh": 11.5,
            "solar_capacity_kw": 90.0,
            "grid_zone": "Tech-East",
            "amenities": "Rooftop Solar, Co-working Pod, Cafe",
            "chargers": [
                ("WHT-01", "CCS2", 150.0, "available", 403.0, 125.0, 38.0, 0.007, 310, 0.991),
                ("WHT-02", "CCS2", 150.0, "available", 401.5, 121.0, 37.5, 0.009, 345, 0.989),
                ("WHT-03", "Type2", 22.0, "occupied", 399.0, 31.0, 34.2, 0.011, 410, 0.976),
                ("WHT-04", "CHAdeMO", 50.0, "available", 397.8, 65.0, 38.8, 0.014, 520, 0.972),
                ("WHT-05", "CCS2", 60.0, "available", 388.0, 89.0, 56.4, 0.055, 1340, 0.918),
            ],
        },
        {
            "name": "ApexCharge MG Road Central",
            "address": "Church Street & MG Road Junction",
            "city": "Bengaluru",
            "latitude": 12.9756,
            "longitude": 77.6066,
            "base_price_per_kwh": 14.5,
            "solar_capacity_kw": 25.0,
            "grid_zone": "Metro-Central",
            "amenities": "Valet, Express Dining, Covered Parking",
            "chargers": [
                ("MGR-01", "CCS2", 120.0, "occupied", 399.4, 115.0, 41.2, 0.013, 610, 0.974),
                ("MGR-02", "CCS2", 60.0, "occupied", 397.2, 82.0, 44.0, 0.018, 720, 0.968),
                ("MGR-03", "Type2", 22.0, "available", 400.2, 30.0, 33.8, 0.006, 240, 0.989),
            ],
        },
        {
            "name": "SunDrive Electronic City Expressway",
            "address": "Hosur Road, Electronic City Phase 1",
            "city": "Bengaluru",
            "latitude": 12.8452,
            "longitude": 77.6602,
            "base_price_per_kwh": 10.8,
            "solar_capacity_kw": 110.0,
            "grid_zone": "Highway-South",
            "amenities": "Solar Microgrid, Highway Diner, Tire Air",
            "chargers": [
                ("ELC-01", "CCS2", 180.0, "available", 404.0, 130.0, 36.8, 0.005, 190, 0.992),
                ("ELC-02", "CCS2", 120.0, "available", 402.1, 110.0, 37.9, 0.008, 280, 0.986),
                ("ELC-03", "CHAdeMO", 50.0, "available", 398.9, 64.0, 35.1, 0.010, 405, 0.981),
                ("ELC-04", "Type2", 22.0, "faulty", 361.0, 98.0, 71.8, 0.140, 1920, 0.835),
            ],
        },
        {
            "name": "NorthStar Hebbal Highway Plaza",
            "address": "Bellary Road, Near Hebbal Flyover",
            "city": "Bengaluru",
            "latitude": 13.0358,
            "longitude": 77.5970,
            "base_price_per_kwh": 11.2,
            "solar_capacity_kw": 75.0,
            "grid_zone": "Airport-North",
            "amenities": "Airport Lounge, Cafe, Fast Restroom",
            "chargers": [
                ("HEB-01", "CCS2", 120.0, "available", 401.0, 106.0, 37.2, 0.008, 310, 0.985),
                ("HEB-02", "CCS2", 60.0, "occupied", 398.2, 79.0, 39.6, 0.012, 490, 0.977),
                ("HEB-03", "Type2", 22.0, "available", 400.5, 31.5, 34.0, 0.006, 220, 0.990),
            ],
        },
        {
            "name": "GreenPulse Jayanagar Eco Station",
            "address": "11th Main, 4th Block Jayanagar",
            "city": "Bengaluru",
            "latitude": 12.9299,
            "longitude": 77.5838,
            "base_price_per_kwh": 11.8,
            "solar_capacity_kw": 55.0,
            "grid_zone": "South-Residential",
            "amenities": "Park Adjacent, Organic Cafe, WiFi",
            "chargers": [
                ("JAY-01", "CCS2", 60.0, "available", 401.8, 72.0, 34.5, 0.007, 275, 0.989),
                ("JAY-02", "Type2", 22.0, "available", 400.1, 29.0, 32.8, 0.004, 180, 0.992),
                ("JAY-03", "CHAdeMO", 50.0, "occupied", 396.4, 67.0, 41.0, 0.015, 580, 0.971),
            ],
        },
        {
            "name": "AeroCharge Yelahanka Corridor",
            "address": "NH-44 Airport Express, Yelahanka",
            "city": "Bengaluru",
            "latitude": 13.1007,
            "longitude": 77.5963,
            "base_price_per_kwh": 10.5,
            "solar_capacity_kw": 120.0,
            "grid_zone": "Airport-Express",
            "amenities": "120kW Solar Farm, Express Mart, Restroom",
            "chargers": [
                ("YEL-01", "CCS2", 180.0, "available", 403.5, 134.0, 35.9, 0.005, 160, 0.993),
                ("YEL-02", "CCS2", 120.0, "available", 401.9, 114.0, 36.4, 0.007, 230, 0.988),
                ("YEL-03", "Type2", 22.0, "available", 386.0, 84.0, 57.1, 0.052, 1290, 0.912),
            ],
        },
    ]

    created_stations = []
    created_chargers = []
    for s in stations_spec:
        station = Station(
            name=s["name"],
            address=s["address"],
            city=s["city"],
            latitude=s["latitude"],
            longitude=s["longitude"],
            base_price_per_kwh=s["base_price_per_kwh"],
            solar_capacity_kw=s["solar_capacity_kw"],
            grid_zone=s["grid_zone"],
            amenities=s["amenities"],
            is_active=True,
        )
        db.session.add(station)
        db.session.flush()
        created_stations.append(station)

        for code, conn, kw, st, v, c, temp, err, up, pf in s["chargers"]:
            charger = Charger(
                station_id=station.id,
                code=code,
                connector_type=conn,
                power_kw=kw,
                status=st,
                voltage_v=v,
                current_a=c,
                temperature_c=temp,
                error_rate=err,
                uptime_hours=up,
                power_factor=pf,
            )
            db.session.add(charger)
            db.session.flush()
            created_chargers.append(charger)

    # 3. Sample Bookings
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    sample_bookings = [
        Booking(
            user_id=owner.id,
            station_id=created_stations[0].id,
            charger_id=created_chargers[0].id,
            start_time=now + timedelta(hours=2),
            duration_minutes=45,
            estimated_kwh=26.5,
            price_per_kwh=11.8,
            total_cost=312.70,
            status="confirmed",
        ),
        Booking(
            user_id=owner.id,
            station_id=created_stations[2].id,
            charger_id=created_chargers[8].id,
            start_time=now - timedelta(days=1, hours=3),
            duration_minutes=35,
            estimated_kwh=31.0,
            price_per_kwh=10.9,
            total_cost=337.90,
            status="completed",
        ),
        Booking(
            user_id=admin.id,
            station_id=created_stations[4].id,
            charger_id=created_chargers[16].id,
            start_time=now - timedelta(hours=5),
            duration_minutes=30,
            estimated_kwh=28.0,
            price_per_kwh=10.4,
            total_cost=291.20,
            status="completed",
        ),
    ]
    db.session.add_all(sample_bookings)

    # 4. Seed last 7 days of hourly historical logs for analytics
    rng = random.Random(42)
    history_rows = []
    for st in created_stations:
        for day_offset in range(7):
            for hr in range(0, 24, 3):
                ts = now - timedelta(days=day_offset, hours=hr)
                occ = round(min(0.95, max(0.10, 0.25 + (0.45 if hr in (9, 18, 21) else 0.12) + rng.uniform(-0.08, 0.08))), 3)
                sessions = max(1, int(occ * len(st.chargers) * 1.4))
                energy = round(sessions * rng.uniform(16.0, 28.0), 2)
                solar = round(st.solar_capacity_kw * max(0.0, 0.85 if 10 <= ts.hour <= 15 else 0.15), 2)
                history_rows.append(
                    ChargingHistory(
                        station_id=st.id,
                        timestamp=ts,
                        hour_of_day=ts.hour,
                        day_of_week=ts.weekday(),
                        occupancy_rate=occ,
                        sessions_count=sessions,
                        energy_delivered_kwh=energy,
                        solar_generation_kw=solar,
                        grid_demand_index=round(occ * 0.9, 2),
                        temperature_c=round(rng.uniform(24.0, 34.0), 1),
                    )
                )
    db.session.add_all(history_rows)
    db.session.commit()
