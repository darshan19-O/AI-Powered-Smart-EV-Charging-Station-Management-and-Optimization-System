# VoltAI — AI-Powered Smart EV Charging Station Management & Optimization System

Built from the specifications in `information.txt`, combining a **Python Flask + Scikit-learn ML** backend with a **React.js + OpenStreetMap (Leaflet) + Chart.js** frontend and **JWT** authentication.

## Key Features Implemented

### Core EV Owner & Admin Modules
- **Smart Station Finder & Live Map**: Searchable station directory with interactive OpenStreetMap (Leaflet) markers and filters by connector (`CCS2`, `Type2`, `CHAdeMO`) and live availability.
- **Live Charger Availability**: Real-time breakdown of `available`, `occupied`, and `faulty` chargers per station with power ratings and ML fault badges.
- **Smart Slot Booking**: Reserve specific charging slots with locked-in AI dynamic pricing, cost calculation, and booking cancellation.
- **Admin Dashboard**: Role-protected (`admin`) KPIs, Chart.js station revenue & solar analytics, new station deployment, and charger repair/status controls.

### 5 AI / Machine Learning Modules (`backend/ml/`)
1. **AI-Based Charging Demand Prediction** (`RandomForestRegressor`): Forecasts 24-hour station occupancy rates, crowding levels, and estimated wait times.
2. **Battery-Aware Station & Optimal Route Recommendation**: Evaluates remaining battery %, vehicle range, safety reserve, connector compatibility, and trip origin/destination to rank stations and suggest optimal en-route charging stops.
3. **Renewable Energy-Based Charging Optimization**: Models solar PV generation curves alongside predicted grid demand to recommend the greenest, lowest-cost charging windows.
4. **Intelligent Dynamic Pricing**: Adjusts per-kWh tariffs using predicted demand surge multipliers, time-of-use grid tariffs, and solar surplus discounts.
5. **Predictive Charger Fault Detection** (`RandomForestClassifier` + `IsolationForest`): Analyzes charger electrical and thermal telemetry (`voltage_v`, `current_a`, `temperature_c`, `error_rate`, `uptime_hours`, `power_factor`) to flag `Warning` / `Critical` risks and anomaly alerts before failure.

---

## Running Locally

### 1. Backend (Python Flask + Scikit-learn)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python ml/train_models.py
python app.py
```
- Runs on `http://127.0.0.1:5000`.
- Uses SQLite (`backend/ev_charging.db`) by default for zero-config startup.
- To connect to **MySQL 8.0**, import `backend/schema.sql` and set `DATABASE_URL`:
  ```powershell
  $env:DATABASE_URL="mysql+pymysql://root:YOUR_PASSWORD@localhost:3306/ev_charging"
  python app.py
  ```

### 2. Frontend (React.js + Vite + Leaflet + Chart.js)
```powershell
cd frontend
npm install
npm run dev
```
- Runs on `http://localhost:5173` (proxying `/api` to `http://127.0.0.1:5000`).

### Demo Accounts (JWT Auth)
- **EV Owner**: `owner@evsmart.com` / `owner123`
- **Grid Admin**: `admin@evsmart.com` / `admin123`
