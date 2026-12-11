-- MySQL 8.0 Schema for AI-Powered Smart EV Charging Station Management System
CREATE DATABASE IF NOT EXISTS ev_charging;
USE ev_charging;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'owner',
    vehicle_model VARCHAR(120) DEFAULT 'Tata Nexon EV Max',
    battery_capacity_kwh FLOAT DEFAULT 40.5,
    max_range_km FLOAT DEFAULT 320.0,
    preferred_connector VARCHAR(32) DEFAULT 'CCS2',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    address VARCHAR(255) NOT NULL,
    city VARCHAR(80) NOT NULL,
    latitude FLOAT NOT NULL,
    longitude FLOAT NOT NULL,
    base_price_per_kwh FLOAT NOT NULL DEFAULT 12.0,
    solar_capacity_kw FLOAT NOT NULL DEFAULT 30.0,
    grid_zone VARCHAR(64) DEFAULT 'Metro-North',
    amenities VARCHAR(255) DEFAULT 'WiFi, Cafe, Restroom',
    is_active BOOLEAN DEFAULT TRUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chargers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    station_id INT NOT NULL,
    code VARCHAR(40) NOT NULL,
    connector_type VARCHAR(32) NOT NULL,
    power_kw FLOAT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'available',
    voltage_v FLOAT DEFAULT 400.0,
    current_a FLOAT DEFAULT 75.0,
    temperature_c FLOAT DEFAULT 36.0,
    error_rate FLOAT DEFAULT 0.01,
    uptime_hours FLOAT DEFAULT 420.0,
    power_factor FLOAT DEFAULT 0.98,
    FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    station_id INT NOT NULL,
    charger_id INT NOT NULL,
    start_time DATETIME NOT NULL,
    duration_minutes INT NOT NULL DEFAULT 45,
    estimated_kwh FLOAT NOT NULL DEFAULT 22.0,
    price_per_kwh FLOAT NOT NULL,
    total_cost FLOAT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'confirmed',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE,
    FOREIGN KEY (charger_id) REFERENCES chargers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS charging_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    station_id INT NOT NULL,
    timestamp DATETIME NOT NULL,
    hour_of_day INT NOT NULL,
    day_of_week INT NOT NULL,
    occupancy_rate FLOAT NOT NULL,
    sessions_count INT NOT NULL,
    energy_delivered_kwh FLOAT NOT NULL,
    solar_generation_kw FLOAT NOT NULL,
    grid_demand_index FLOAT NOT NULL,
    temperature_c FLOAT NOT NULL,
    FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE
);
