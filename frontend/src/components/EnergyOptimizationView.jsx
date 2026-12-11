import { useEffect, useState } from "react";
import { Sun, TrendingUp, DollarSign } from "lucide-react";
import { Line, Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { api } from "../api";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Tooltip, Legend, Filler);

export default function EnergyOptimizationView({ stations }) {
  const [stationId, setStationId] = useState(stations[0]?.id || 1);
  const [requiredKwh, setRequiredKwh] = useState(24);
  const [dayOfWeek, setDayOfWeek] = useState(new Date().getDay() === 0 ? 6 : new Date().getDay() - 1);
  const [demandData, setDemandData] = useState(null);
  const [renewableData, setRenewableData] = useState(null);

  useEffect(() => {
    if (!stationId) return;
    api.getDemandForecast(stationId, dayOfWeek).then(setDemandData).catch(console.error);
    api.getRenewablePlan(stationId, requiredKwh).then(setRenewableData).catch(console.error);
  }, [stationId, requiredKwh, dayOfWeek]);

  const demandChart = demandData
    ? {
        labels: demandData.forecast.map((f) => f.label),
        datasets: [
          {
            label: "AI Predicted Occupancy (%)",
            data: demandData.forecast.map((f) => f.predicted_occupancy),
            borderColor: "#38bdf8",
            backgroundColor: "rgba(56, 189, 248, 0.16)",
            fill: true,
            tension: 0.35,
          },
        ],
      }
    : null;

  const renewableChart = renewableData
    ? {
        labels: renewableData.hourly_schedule.map((h) => h.label),
        datasets: [
          {
            label: "Solar Output (kW)",
            data: renewableData.hourly_schedule.map((h) => h.solar_kw),
            backgroundColor: "rgba(16, 185, 129, 0.7)",
            borderRadius: 4,
            yAxisID: "y",
          },
          {
            label: "Dynamic Price (₹/kWh)",
            data: renewableData.hourly_schedule.map((h) => h.dynamic_price_per_kwh),
            backgroundColor: "rgba(245, 158, 11, 0.75)",
            borderRadius: 4,
            yAxisID: "y1",
          },
        ],
      }
    : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
      <div className="card" style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "end" }}>
        <div style={{ flex: "1 1 260px" }}>
          <label className="field-label">Station</label>
          <select className="select" value={stationId} onChange={(e) => setStationId(Number(e.target.value))}>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} (Solar {s.solar_capacity_kw} kW)
              </option>
            ))}
          </select>
        </div>

        <div style={{ width: "180px" }}>
          <label className="field-label">Day Profile</label>
          <select className="select" value={dayOfWeek} onChange={(e) => setDayOfWeek(Number(e.target.value))}>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div style={{ width: "180px" }}>
          <label className="field-label">Energy Needed (kWh)</label>
          <input
            type="number"
            min={5}
            max={90}
            className="input"
            value={requiredKwh}
            onChange={(e) => setRequiredKwh(Number(e.target.value || 20))}
          />
        </div>
      </div>

      {demandData && renewableData && (
        <>
          <div className="grid-3">
            <div className="card">
              <div className="muted">Peak Crowding Window</div>
              <div className="kpi-value" style={{ color: "#f87171" }}>
                {demandData.summary.peak_hour.label} ({demandData.summary.peak_hour.predicted_occupancy}%)
              </div>
              <div className="muted">Avoid peak surge tariff &amp; queues</div>
            </div>
            <div className="card">
              <div className="muted">Best Green Window</div>
              <div className="kpi-value" style={{ color: "#34d399" }}>
                {renewableData.recommended_windows[0].label}
              </div>
              <div className="muted">
                Solar {renewableData.recommended_windows[0].solar_kw} kW • ₹
                {renewableData.recommended_windows[0].dynamic_price_per_kwh}/kWh
              </div>
            </div>
            <div className="card">
              <div className="muted">Smart Schedule Savings</div>
              <div className="kpi-value" style={{ color: "#fbbf24" }}>
                ₹{renewableData.potential_savings}
              </div>
              <div className="muted">vs peak hour for {renewableData.required_kwh} kWh (~{renewableData.estimated_charge_minutes} min)</div>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <TrendingUp size={18} color="#38bdf8" /> 24-Hour AI Demand Prediction (RandomForest)
                </h3>
              </div>
              {demandChart && (
                <Line
                  data={demandChart}
                  options={{
                    responsive: true,
                    plugins: { legend: { labels: { color: "#cbd5e1" } } },
                    scales: {
                      x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(148,163,184,0.08)" } },
                      y: { min: 0, max: 100, ticks: { color: "#94a3b8" }, grid: { color: "rgba(148,163,184,0.08)" } },
                    },
                  }}
                />
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <Sun size={18} color="#10b981" /> Solar Generation vs Dynamic Tariff
                </h3>
              </div>
              {renewableChart && (
                <Bar
                  data={renewableChart}
                  options={{
                    responsive: true,
                    plugins: { legend: { labels: { color: "#cbd5e1" } } },
                    scales: {
                      x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(148,163,184,0.08)" } },
                      y: { position: "left", ticks: { color: "#34d399" }, grid: { color: "rgba(148,163,184,0.08)" } },
                      y1: { position: "right", ticks: { color: "#fbbf24" }, grid: { drawOnChartArea: false } },
                    },
                  }}
                />
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <DollarSign size={18} color="#fbbf24" /> Top Recommended Green &amp; Low-Cost Charging Windows
              </h3>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Time Slot</th>
                    <th>Solar Generation</th>
                    <th>Predicted Demand</th>
                    <th>Dynamic Rate</th>
                    <th>Est. Session Cost</th>
                    <th>Green Score</th>
                  </tr>
                </thead>
                <tbody>
                  {renewableData.recommended_windows.map((w) => (
                    <tr key={w.hour}>
                      <td><strong>{w.label}</strong></td>
                      <td>
                        <span className="badge badge-green">
                          {w.solar_kw} kW ({w.solar_share_pct}%)
                        </span>
                      </td>
                      <td>{w.predicted_occupancy_pct}% ({w.crowding_level})</td>
                      <td>₹{w.dynamic_price_per_kwh}/kWh</td>
                      <td><strong>₹{w.estimated_session_cost}</strong></td>
                      <td><span className="badge badge-blue">{w.green_optimization_score}/100</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
