import { useState, useEffect } from "react";
import { Navigation, BatteryCharging, Sparkles, Zap, MapPin } from "lucide-react";
import { api } from "../api";
import StationMap from "./StationMap";

const AREAS = [
  { id: "mg_road", label: "MG Road Central", lat: 12.9756, lon: 77.6066 },
  { id: "indiranagar", label: "Indiranagar 100ft Rd", lat: 12.9784, lon: 77.6408 },
  { id: "koramangala", label: "Koramangala 4th Block", lat: 12.9352, lon: 77.6245 },
  { id: "jayanagar", label: "Jayanagar 4th Block", lat: 12.9299, lon: 77.5838 },
  { id: "whitefield", label: "Whitefield Tech Park", lat: 12.985, lon: 77.7366 },
  { id: "hebbal", label: "Hebbal Flyover", lat: 13.0358, lon: 77.597 },
  { id: "ecity", label: "Electronic City Phase 1", lat: 12.8452, lon: 77.6602 },
  { id: "airport", label: "Kempegowda Int'l Airport", lat: 13.1986, lon: 77.7066 },
];

const TRIP_PRESETS = [
  { label: "MG Road → Kempegowda Airport (Low Battery)", originId: "mg_road", destId: "airport", bat: 18 },
  { label: "Jayanagar → Whitefield Tech Park", originId: "jayanagar", destId: "whitefield", bat: 26 },
  { label: "Hebbal → Electronic City Corridor", originId: "hebbal", destId: "ecity", bat: 22 },
];

export default function RouteAdvisorView({ stations, onBookStation }) {
  const [originId, setOriginId] = useState("mg_road");
  const [destId, setDestId] = useState("airport");
  const [userLat, setUserLat] = useState(12.9756);
  const [userLon, setUserLon] = useState(77.6066);
  const [destLat, setDestLat] = useState(13.1986);
  const [destLon, setDestLon] = useState(77.7066);
  const [mapPickMode, setMapPickMode] = useState(null); // "origin" | "dest" | null
  const [batteryPct, setBatteryPct] = useState(18);
  const [maxRangeKm, setMaxRangeKm] = useState(320);
  const [batteryCapacityKwh, setBatteryCapacityKwh] = useState(40.5);
  const [connector, setConnector] = useState("CCS2");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  async function runAdvisor(overrides = {}) {
    setLoading(true);
    try {
      const payload = {
        user_lat: Number(overrides.uLat ?? userLat),
        user_lon: Number(overrides.uLon ?? userLon),
        dest_lat: Number(overrides.dLat ?? destLat),
        dest_lon: Number(overrides.dLon ?? destLon),
        battery_pct: Number(overrides.bat ?? batteryPct),
        max_range_km: Number(maxRangeKm),
        battery_capacity_kwh: Number(batteryCapacityKwh),
        preferred_connector: connector,
      };
      const data = await api.recommendStations(payload);
      setResult(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runAdvisor();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyPreset = (p) => {
    const orig = AREAS.find((a) => a.id === p.originId);
    const dst = AREAS.find((a) => a.id === p.destId);
    setOriginId(p.originId);
    setDestId(p.destId);
    setUserLat(orig.lat);
    setUserLon(orig.lon);
    setDestLat(dst.lat);
    setDestLon(dst.lon);
    setBatteryPct(p.bat);
    runAdvisor({ uLat: orig.lat, uLon: orig.lon, dLat: dst.lat, dLon: dst.lon, bat: p.bat });
  };

  const handleOriginChange = (id) => {
    setOriginId(id);
    const area = AREAS.find((a) => a.id === id);
    if (area) {
      setUserLat(area.lat);
      setUserLon(area.lon);
    }
  };

  const handleDestChange = (id) => {
    setDestId(id);
    const area = AREAS.find((a) => a.id === id);
    if (area) {
      setDestLat(area.lat);
      setDestLon(area.lon);
    }
  };

  const handleMapPick = (coords) => {
    if (mapPickMode === "origin") {
      setOriginId("custom");
      setUserLat(coords.lat);
      setUserLon(coords.lon);
      setMapPickMode(null);
      runAdvisor({ uLat: coords.lat, uLon: coords.lon });
    } else if (mapPickMode === "dest") {
      setDestId("custom");
      setDestLat(coords.lat);
      setDestLon(coords.lon);
      setMapPickMode(null);
      runAdvisor({ dLat: coords.lat, dLon: coords.lon });
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Navigation size={18} color="#38bdf8" /> Battery-Aware Station &amp; Optimal Route AI
          </h3>
          <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
            {TRIP_PRESETS.map((p) => (
              <button key={p.label} className="btn" style={{ fontSize: "0.78rem", padding: "0.35rem 0.65rem" }} onClick={() => applyPreset(p)}>
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid-4">
          <div>
            <label className="field-label">Battery Remaining (%)</label>
            <input
              type="number"
              min={3}
              max={100}
              className="input"
              value={batteryPct}
              onChange={(e) => setBatteryPct(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Full Vehicle Range (km)</label>
            <input
              type="number"
              min={80}
              max={700}
              className="input"
              value={maxRangeKm}
              onChange={(e) => setMaxRangeKm(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Battery Capacity (kWh)</label>
            <input
              type="number"
              min={15}
              max={120}
              step="0.5"
              className="input"
              value={batteryCapacityKwh}
              onChange={(e) => setBatteryCapacityKwh(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Preferred Connector</label>
            <select className="select" value={connector} onChange={(e) => setConnector(e.target.value)}>
              <option value="CCS2">CCS2</option>
              <option value="Type2">Type2</option>
              <option value="CHAdeMO">CHAdeMO</option>
              <option value="ANY">Any Connector</option>
            </select>
          </div>
        </div>

        <div className="grid-4" style={{ marginTop: "0.85rem", alignItems: "end" }}>
          <div>
            <label className="field-label">Origin Location</label>
            <div style={{ display: "flex", gap: "0.4rem" }}>
              <select className="select" value={originId} onChange={(e) => handleOriginChange(e.target.value)}>
                {AREAS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
                {originId === "custom" && <option value="custom">Custom Map Pin</option>}
              </select>
              <button
                type="button"
                className={`btn ${mapPickMode === "origin" ? "btn-primary" : ""}`}
                style={{ padding: "0.45rem 0.6rem", flexShrink: 0 }}
                title="Pick origin on map"
                onClick={() => setMapPickMode(mapPickMode === "origin" ? null : "origin")}
              >
                <MapPin size={15} />
              </button>
            </div>
          </div>
          <div>
            <label className="field-label">Destination Location</label>
            <div style={{ display: "flex", gap: "0.4rem" }}>
              <select className="select" value={destId} onChange={(e) => handleDestChange(e.target.value)}>
                {AREAS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
                {destId === "custom" && <option value="custom">Custom Map Pin</option>}
              </select>
              <button
                type="button"
                className={`btn ${mapPickMode === "dest" ? "btn-primary" : ""}`}
                style={{ padding: "0.45rem 0.6rem", flexShrink: 0 }}
                title="Pick destination on map"
                onClick={() => setMapPickMode(mapPickMode === "dest" ? null : "dest")}
              >
                <MapPin size={15} />
              </button>
            </div>
          </div>
          <div>
            {mapPickMode ? (
              <span className="badge badge-purple">
                Click on map to set {mapPickMode === "origin" ? "Origin" : "Destination"}
              </span>
            ) : (
              result?.vehicle_status && (
                <div className="muted">
                  Safe range: <strong style={{ color: "#34d399" }}>{result.vehicle_status.safe_range_km} km</strong> (raw{" "}
                  {result.vehicle_status.remaining_range_km} km)
                </div>
              )
            )}
          </div>
          <button className="btn btn-primary" onClick={() => runAdvisor()} disabled={loading}>
            <Sparkles size={16} /> {loading ? "Computing Route..." : "Compute Optimal Route"}
          </button>
        </div>
      </div>

      {result && (
        <div className="split-map">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Recommended Route &amp; Charging Stop</h3>
              {result.route_plan && (
                <span className={`badge ${result.route_plan.charging_stop_recommended ? "badge-amber" : "badge-green"}`}>
                  {result.route_plan.charging_stop_recommended ? "Charging Stop Required" : "Direct Reachable"}
                </span>
              )}
            </div>

            {result.route_plan && (
              <div className="card" style={{ background: "var(--bg-elevated)", marginBottom: "0.9rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                  <div>
                    <div className="muted">Trip Distance</div>
                    <strong>{result.route_plan.direct_distance_km} km</strong>
                  </div>
                  <div>
                    <div className="muted">Recommended Stop</div>
                    <strong style={{ color: "#34d399" }}>
                      {result.route_plan.recommended_stop?.station?.name || "None needed"}
                    </strong>
                  </div>
                  {result.route_plan.recommended_stop && (
                    <div>
                      <div className="muted">Est. Charge Time / Cost</div>
                      <strong>
                        {result.route_plan.recommended_stop.estimated_charge_minutes} min • ₹
                        {result.route_plan.recommended_stop.estimated_charge_cost}
                      </strong>
                    </div>
                  )}
                </div>
              </div>
            )}

            <StationMap
              stations={stations}
              selectedStationId={result.route_plan?.recommended_stop?.station?.id}
              userLocation={{ lat: Number(userLat), lon: Number(userLon) }}
              routeWaypoints={result.route_plan?.waypoints}
              onMapClick={mapPickMode ? handleMapPick : null}
              height={420}
            />
          </div>

          <div className="station-list">
            {result.recommendations.map((rec, idx) => (
              <div key={rec.station.id} className="station-item">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <span className="badge badge-blue" style={{ marginRight: "0.45rem" }}>
                      #{idx + 1} AI Score: {rec.ai_suitability_score}
                    </span>
                    <strong>{rec.station.name}</strong>
                  </div>
                  <button
                    className="btn btn-primary"
                    style={{ padding: "0.35rem 0.75rem", fontSize: "0.8rem" }}
                    onClick={() => {
                      const full = stations.find((s) => s.id === rec.station.id) || rec.station;
                      onBookStation(full);
                    }}
                  >
                    <Zap size={13} /> Reserve
                  </button>
                </div>

                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", marginTop: "0.6rem" }}>
                  <span className={`badge ${rec.reachable_now ? "badge-green" : "badge-red"}`}>
                    <BatteryCharging size={12} /> {rec.distance_km} km away ({rec.reachable_now ? "Reachable" : "Out of Range"})
                  </span>
                  <span className={`badge ${rec.connector_compatible ? "badge-green" : "badge-red"}`}>
                    {rec.connector_compatible ? "Compatible" : "Connector Mismatch"}
                  </span>
                  <span className="badge badge-purple">
                    Detour +{rec.detour_km} km
                  </span>
                </div>

                <div className="muted" style={{ marginTop: "0.55rem", display: "flex", justifyContent: "space-between" }}>
                  <span>
                    Dynamic: ₹{rec.dynamic_price_per_kwh}/kWh (Solar -{rec.solar_discount_pct}%)
                  </span>
                  <span>
                    Crowding: {rec.predicted_occupancy_pct}% ({rec.crowding_level})
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
