import { MapPin, Zap, Search, AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import StationMap from "./StationMap";

export default function StationFinderView({
  stations,
  selectedStation,
  onSelectStation,
  search,
  onSearchChange,
  connectorFilter,
  onConnectorChange,
  availableOnly,
  onAvailableOnlyChange,
  onBookStation,
}) {
  const statusBadge = (status) => {
    if (status === "available") return "badge badge-green";
    if (status === "occupied") return "badge badge-amber";
    return "badge badge-red";
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.15rem" }}>
      <div className="card" style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 240px" }}>
          <Search
            size={16}
            style={{ position: "absolute", left: "0.75rem", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }}
          />
          <input
            className="input"
            style={{ paddingLeft: "2.25rem" }}
            placeholder="Search station name or street..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>

        <select
          className="select"
          style={{ width: "170px" }}
          value={connectorFilter}
          onChange={(e) => onConnectorChange(e.target.value)}
        >
          <option value="ALL">All Connectors</option>
          <option value="CCS2">CCS2 Fast DC</option>
          <option value="Type2">Type2 AC</option>
          <option value="CHAdeMO">CHAdeMO</option>
        </select>

        <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.88rem", cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => onAvailableOnlyChange(e.target.checked)}
          />
          Available chargers only
        </label>
      </div>

      <div className="split-map">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <MapPin size={18} color="#10b981" /> Live Charging Network (OpenStreetMap)
            </h3>
            <span className="muted">{stations.length} stations</span>
          </div>
          <StationMap
            stations={stations}
            selectedStationId={selectedStation?.id}
            onSelectStation={onSelectStation}
            height={520}
          />
        </div>

        <div className="station-list">
          {stations.map((st) => {
            const avail = st.availability;
            const pricing = st.live_ai?.pricing;
            const isSelected = selectedStation?.id === st.id;
            return (
              <div
                key={st.id}
                className={`station-item ${isSelected ? "selected" : ""}`}
                onClick={() => onSelectStation(st)}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem" }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "1rem" }}>{st.name}</div>
                    <div className="muted">{st.address}, {st.city}</div>
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div style={{ fontWeight: 700, color: "#34d399" }}>
                      ₹{pricing?.dynamic_price_per_kwh ?? st.base_price_per_kwh}/kWh
                    </div>
                    <div className="muted" style={{ fontSize: "0.75rem" }}>
                      Base ₹{st.base_price_per_kwh} • Solar {st.solar_capacity_kw}kW
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", marginTop: "0.65rem" }}>
                  <span className="badge badge-green">
                    <CheckCircle2 size={12} /> {avail.available} Available
                  </span>
                  <span className="badge badge-amber">
                    <Clock size={12} /> {avail.occupied} Occupied
                  </span>
                  {avail.faulty > 0 && (
                    <span className="badge badge-red">
                      <AlertTriangle size={12} /> {avail.faulty} Faulty
                    </span>
                  )}
                  <span className="badge badge-blue">
                    AI Demand: {st.live_ai?.predicted_occupancy_pct ?? 0}% ({st.live_ai?.crowding_level})
                  </span>
                </div>

                <div className="charger-chip-grid">
                  {(st.chargers || []).map((ch) => (
                    <div key={ch.id} className="charger-chip">
                      <span className={statusBadge(ch.status)}>{ch.status}</span>
                      <span>{ch.code}</span>
                      <span className="muted">{ch.connector_type} • {ch.power_kw}kW</span>
                      {ch.fault_prediction?.risk_level !== "Healthy" && (
                        <span
                          className={
                            ch.fault_prediction.risk_level === "Critical" ? "badge badge-red" : "badge badge-amber"
                          }
                        >
                          ML: {ch.fault_prediction.risk_level}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.85rem" }}>
                  <span className="muted" style={{ fontSize: "0.78rem" }}>
                    {st.amenities?.join(" • ")}
                  </span>
                  <button
                    className="btn btn-primary"
                    style={{ padding: "0.4rem 0.85rem", fontSize: "0.82rem" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onBookStation(st);
                    }}
                  >
                    <Zap size={14} /> Book Slot
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
