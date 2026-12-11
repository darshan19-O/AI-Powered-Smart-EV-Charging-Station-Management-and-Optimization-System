import { useEffect, useState } from "react";
import { ShieldAlert, PlusCircle, Wrench, Activity, BarChart3, MapPin, Users } from "lucide-react";
import { Bar } from "react-chartjs-2";
import { api } from "../api";
import StationMap from "./StationMap";
import AddressMapPickerModal from "./AddressMapPickerModal";

export default function AdminDashboardView({ user, stations = [], onRequireAuth, onRefreshStations }) {
  const [overview, setOverview] = useState(null);
  const [faults, setFaults] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [showAddressMapModal, setShowAddressMapModal] = useState(false);
  const [selectedAdminStation, setSelectedAdminStation] = useState(null);
  const [pickedPin, setPickedPin] = useState({ lat: 12.9611, lon: 77.6387, label: "New Station Location" });
  const [form, setForm] = useState({
    name: "",
    address: "",
    city: "Bengaluru",
    base_price_per_kwh: 12.0,
    solar_capacity_kw: 50.0,
  });
  const [message, setMessage] = useState("");

  async function loadAdminData() {
    if (!user || user.role !== "admin") return;
    const [ov, fl, bk] = await Promise.all([
      api.getAdminOverview(),
      api.getFaultPredictions(),
      api.getBookings(),
    ]);
    setOverview(ov);
    setFaults(fl);
    setBookings(bk.bookings || []);
  }

  useEffect(() => {
    loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (!user || user.role !== "admin") {
    return (
      <div className="card" style={{ textAlign: "center", padding: "2.5rem" }}>
        <h3>Administrator Access Required</h3>
        <p className="muted">
          Manage stations, chargers, revenue analytics, and ML predictive fault alerts. Sign in with the Demo Grid Admin account.
        </p>
        <button className="btn btn-primary" onClick={onRequireAuth}>
          Sign In as Grid Admin
        </button>
      </div>
    );
  }

  async function handleAddStation(e) {
    e.preventDefault();
    await api.createStation({
      ...form,
      latitude: pickedPin.lat,
      longitude: pickedPin.lon,
      base_price_per_kwh: Number(form.base_price_per_kwh),
      solar_capacity_kw: Number(form.solar_capacity_kw),
    });
    setShowAdd(false);
    setForm({ ...form, name: "", address: "" });
    setMessage("New charging station deployed to network at the pinned map location.");
    await loadAdminData();
    onRefreshStations();
  }

  async function handleRepairOrToggle(chargerId, nextStatus) {
    await api.updateCharger(chargerId, {
      status: nextStatus,
      reset_telemetry: nextStatus === "available",
    });
    setMessage(`Charger #${chargerId} updated to '${nextStatus}'.`);
    await loadAdminData();
    onRefreshStations();
  }

  const revenueChart = overview
    ? {
        labels: overview.station_analytics.map((s) => s.station_name.split(" ").slice(0, 2).join(" ")),
        datasets: [
          {
            label: "Estimated Revenue (₹)",
            data: overview.station_analytics.map((s) => s.revenue),
            backgroundColor: "rgba(56, 189, 248, 0.78)",
            borderRadius: 6,
          },
          {
            label: "Solar Capacity (kW)",
            data: overview.station_analytics.map((s) => s.solar_capacity_kw),
            backgroundColor: "rgba(16, 185, 129, 0.78)",
            borderRadius: 6,
          },
        ],
      }
    : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
      {message && <div className="alert alert-success">{message}</div>}

      {overview && (
        <div className="grid-4">
          <div className="card">
            <div className="muted">Active Stations / Chargers</div>
            <div className="kpi-value">
              {overview.kpis.total_stations} / {overview.kpis.total_chargers}
            </div>
            <div className="muted">
              {overview.kpis.available_chargers} avail • {overview.kpis.occupied_chargers} busy •{" "}
              {overview.kpis.faulty_chargers} faulty
            </div>
          </div>
          <div className="card">
            <div className="muted">Total Network Revenue</div>
            <div className="kpi-value" style={{ color: "#34d399" }}>
              ₹{overview.kpis.total_revenue.toLocaleString()}
            </div>
            <div className="muted">{overview.kpis.total_energy_kwh} kWh delivered</div>
          </div>
          <div className="card">
            <div className="muted">Bookings (Active / Total)</div>
            <div className="kpi-value" style={{ color: "#38bdf8" }}>
              {overview.kpis.active_bookings} / {overview.kpis.total_bookings}
            </div>
            <div className="muted">Live slot reservations</div>
          </div>
          <div className="card">
            <div className="muted">ML Predictive Fault Alerts</div>
            <div className="kpi-value" style={{ color: overview.kpis.ai_fault_alerts > 0 ? "#f87171" : "#34d399" }}>
              {overview.kpis.ai_fault_alerts}
            </div>
            <div className="muted">RandomForest + IsolationForest</div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <BarChart3 size={18} color="#38bdf8" /> Station Revenue &amp; Solar Microgrid Capacity
          </h3>
          <button className="btn btn-primary" onClick={() => setShowAdd(!showAdd)}>
            <PlusCircle size={15} /> {showAdd ? "Close Form" : "Add Charging Station"}
          </button>
        </div>

        {showAdd && (
          <form onSubmit={handleAddStation} className="card" style={{ background: "var(--bg-elevated)", marginBottom: "1rem" }}>
            <div className="grid-3">
              <div>
                <label className="field-label">Station Name</label>
                <input
                  className="input"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. VoltHub HSR Sector 2"
                />
              </div>
              <div>
                <label className="field-label">Address (via Map)</label>
                <div style={{ display: "flex", gap: "0.45rem" }}>
                  <input
                    className="input"
                    required
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Click Open Map to pick address..."
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flexShrink: 0, padding: "0.5rem 0.75rem" }}
                    onClick={() => setShowAddressMapModal(true)}
                  >
                    <MapPin size={15} /> Open Map
                  </button>
                </div>
              </div>
              <div>
                <label className="field-label">City</label>
                <input
                  className="input"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
            </div>
            <div className="grid-3" style={{ marginTop: "0.75rem", alignItems: "end" }}>
              <div>
                <label className="field-label">Base Tariff (₹/kWh)</label>
                <input
                  type="number"
                  step="0.5"
                  className="input"
                  value={form.base_price_per_kwh}
                  onChange={(e) => setForm({ ...form, base_price_per_kwh: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Solar Capacity (kW)</label>
                <input
                  type="number"
                  step="5"
                  className="input"
                  value={form.solar_capacity_kw}
                  onChange={(e) => setForm({ ...form, solar_capacity_kw: e.target.value })}
                />
              </div>
              <button className="btn btn-primary" type="submit">
                Deploy Station at Map Pin
              </button>
            </div>
            <div className="muted" style={{ marginTop: "0.65rem", fontSize: "0.82rem" }}>
              <MapPin size={13} style={{ verticalAlign: "middle", marginRight: 4, color: "#a78bfa" }} />
              Click <strong>Open Map</strong> next to Address to search or pin the station location, or click on the{" "}
              <strong>Admin Network Map</strong> below.
            </div>
          </form>
        )}

        {showAddressMapModal && (
          <AddressMapPickerModal
            stations={stations}
            initialPin={pickedPin}
            initialAddress={form.address}
            initialCity={form.city}
            onClose={() => setShowAddressMapModal(false)}
            onConfirm={({ pin, address, city }) => {
              setPickedPin(pin);
              setForm((prev) => ({
                ...prev,
                address: address || prev.address || "Pinned Map Location",
                city: city || prev.city,
              }));
              setShowAddressMapModal(false);
            }}
          />
        )}

        <div className="split-map" style={{ marginBottom: "1.1rem" }}>
          <div>
            <div className="card-header" style={{ marginBottom: "0.5rem" }}>
              <span className="card-title" style={{ fontSize: "0.95rem" }}>
                <MapPin size={16} color="#10b981" /> Admin Network Operations Map
              </span>
              {showAdd ? (
                <span className="badge badge-purple">Click map to move new station pin</span>
              ) : (
                <span className="muted" style={{ fontSize: "0.8rem" }}>Click a station marker to inspect</span>
              )}
            </div>
            <StationMap
              stations={stations}
              selectedStationId={selectedAdminStation?.id}
              onSelectStation={setSelectedAdminStation}
              pickedLocation={showAdd ? pickedPin : null}
              onMapClick={
                showAdd
                  ? (coords) => setPickedPin({ lat: coords.lat, lon: coords.lon, label: form.name || "New Station Pin" })
                  : null
              }
              height={360}
            />
          </div>

          <div>
            {revenueChart && (
              <Bar
                data={revenueChart}
                options={{
                  responsive: true,
                  plugins: { legend: { labels: { color: "#cbd5e1" } } },
                  scales: {
                    x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(148,163,184,0.08)" } },
                    y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(148,163,184,0.08)" } },
                  },
                }}
              />
            )}
            {selectedAdminStation && (
              <div className="card" style={{ background: "var(--bg-elevated)", marginTop: "0.85rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong>{selectedAdminStation.name}</strong>
                  <span className="badge badge-green">
                    {selectedAdminStation.availability?.available}/{selectedAdminStation.availability?.total} available
                  </span>
                </div>
                <div className="muted" style={{ fontSize: "0.82rem", marginTop: "0.2rem" }}>
                  {selectedAdminStation.address} • Solar {selectedAdminStation.solar_capacity_kw} kW • ₹
                  {selectedAdminStation.live_ai?.pricing?.dynamic_price_per_kwh ?? selectedAdminStation.base_price_per_kwh}/kWh
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {faults && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <ShieldAlert size={18} color="#f59e0b" /> Predictive Charger Fault Detection (ML Telemetry)
            </h3>
            <div style={{ display: "flex", gap: "0.45rem" }}>
              <span className="badge badge-red">{faults.summary.critical} Critical</span>
              <span className="badge badge-amber">{faults.summary.warning} Warning</span>
              <span className="badge badge-green">{faults.summary.healthy} Healthy</span>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Charger</th>
                  <th>Station</th>
                  <th>Status</th>
                  <th>ML Risk</th>
                  <th>Failure Prob</th>
                  <th>Telemetry (V / °C / Err / PF)</th>
                  <th>Diagnostic Insights</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {faults.predictions.slice(0, 12).map((p) => (
                  <tr key={p.charger_id}>
                    <td>
                      <strong>{p.code}</strong>
                      <div className="muted" style={{ fontSize: "0.75rem" }}>
                        {p.connector_type} • {p.power_kw}kW
                      </div>
                    </td>
                    <td>{p.station_name}</td>
                    <td>
                      <span
                        className={`badge ${
                          p.status === "available"
                            ? "badge-green"
                            : p.status === "occupied"
                            ? "badge-amber"
                            : "badge-red"
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          p.risk_level === "Critical"
                            ? "badge-red"
                            : p.risk_level === "Warning"
                            ? "badge-amber"
                            : "badge-green"
                        }`}
                      >
                        {p.risk_level}
                      </span>
                    </td>
                    <td>
                      <Activity size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />
                      {p.failure_probability_pct}%
                    </td>
                    <td className="muted" style={{ fontSize: "0.8rem" }}>
                      {p.telemetry.voltage_v}V • {p.telemetry.temperature_c}°C • {(p.telemetry.error_rate * 100).toFixed(1)}% • PF{" "}
                      {p.telemetry.power_factor}
                    </td>
                    <td style={{ maxWidth: "240px", fontSize: "0.8rem" }}>{p.reasons.join("; ")}</td>
                    <td>
                      {p.status === "faulty" || p.risk_level !== "Healthy" ? (
                        <button
                          className="btn btn-primary"
                          style={{ padding: "0.3rem 0.65rem", fontSize: "0.78rem" }}
                          onClick={() => handleRepairOrToggle(p.charger_id, "available")}
                        >
                          <Wrench size={13} /> Repair &amp; Reset
                        </button>
                      ) : (
                        <button
                          className="btn btn-danger"
                          style={{ padding: "0.3rem 0.65rem", fontSize: "0.78rem" }}
                          onClick={() => handleRepairOrToggle(p.charger_id, "faulty")}
                        >
                          Flag Faulty
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Users size={18} color="#38bdf8" /> User Booking Information
          </h3>
          <span className="muted">{bookings.length} total bookings</span>
        </div>

        {bookings.length === 0 ? (
          <p className="muted">No user bookings recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Booking ID</th>
                  <th>User Name</th>
                  <th>Station</th>
                  <th>Charger</th>
                  <th>Start Time</th>
                  <th>Duration / Energy</th>
                  <th>Rate &amp; Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td>#{b.id}</td>
                    <td>
                      <strong>{b.user_name || `User #${b.user_id}`}</strong>
                      <div className="muted" style={{ fontSize: "0.75rem" }}>
                        {b.user_email} {b.vehicle_model ? `• ${b.vehicle_model}` : ""}
                      </div>
                    </td>
                    <td>{b.station_name}</td>
                    <td>
                      {b.charger_code} <span className="muted">({b.connector_type})</span>
                    </td>
                    <td>{new Date(b.start_time).toLocaleString()}</td>
                    <td>
                      {b.duration_minutes} min • {b.estimated_kwh} kWh
                    </td>
                    <td>
                      ₹{b.price_per_kwh}/kWh • <strong>₹{b.total_cost}</strong>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          b.status === "confirmed"
                            ? "badge-green"
                            : b.status === "completed"
                            ? "badge-blue"
                            : "badge-red"
                        }`}
                      >
                        {b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
