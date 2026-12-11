import { useState } from "react";
import { X, Zap, CalendarClock } from "lucide-react";
import { api } from "../api";

export default function BookingModal({ station, user, onClose, onBooked, onRequireAuth }) {
  const bookableChargers = (station.chargers || []).filter((c) => c.status !== "faulty");
  const [chargerId, setChargerId] = useState(
    bookableChargers.find((c) => c.status === "available")?.id || bookableChargers[0]?.id || ""
  );
  const defaultDate = new Date(Date.now() + 30 * 60000);
  const pad = (n) => String(n).padStart(2, "0");
  const localIso = `${defaultDate.getFullYear()}-${pad(defaultDate.getMonth() + 1)}-${pad(defaultDate.getDate())}T${pad(defaultDate.getHours())}:${pad(defaultDate.getMinutes())}`;

  const [startTime, setStartTime] = useState(localIso);
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [estimatedKwh, setEstimatedKwh] = useState(22);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const dynamicPrice = station.live_ai?.pricing?.dynamic_price_per_kwh ?? station.base_price_per_kwh;
  const estTotal = (dynamicPrice * Number(estimatedKwh || 0)).toFixed(2);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await api.createBooking({
        station_id: station.id,
        charger_id: Number(chargerId),
        start_time: startTime,
        duration_minutes: Number(durationMinutes),
        estimated_kwh: Number(estimatedKwh),
      });
      onBooked(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div className="card-header">
          <h3 className="card-title">
            <CalendarClock size={18} color="#10b981" /> Smart Slot Booking
          </h3>
          <button className="btn" onClick={onClose} style={{ padding: "0.3rem 0.5rem" }}>
            <X size={16} />
          </button>
        </div>

        <p className="muted" style={{ marginTop: 0 }}>
          <strong>{station.name}</strong> — {station.address}
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        {bookableChargers.length === 0 ? (
          <div className="alert alert-error">No operational chargers available at this station.</div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
            <div>
              <label className="field-label">Select Charger</label>
              <select
                className="select"
                value={chargerId}
                onChange={(e) => setChargerId(e.target.value)}
                required
              >
                {bookableChargers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.connector_type} ({c.power_kw} kW) [{c.status}]
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Reservation Start Time</label>
              <input
                type="datetime-local"
                className="input"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>

            <div className="grid-2">
              <div>
                <label className="field-label">Duration (mins)</label>
                <input
                  type="number"
                  min={15}
                  max={240}
                  className="input"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Target Energy (kWh)</label>
                <input
                  type="number"
                  min={5}
                  max={100}
                  step="0.5"
                  className="input"
                  value={estimatedKwh}
                  onChange={(e) => setEstimatedKwh(e.target.value)}
                />
              </div>
            </div>

            <div
              className="card"
              style={{
                background: "var(--bg-elevated)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <div className="muted">AI Dynamic Rate</div>
                <strong>₹{dynamicPrice} / kWh</strong>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="muted">Estimated Cost</div>
                <strong style={{ color: "#34d399", fontSize: "1.15rem" }}>₹{estTotal}</strong>
              </div>
            </div>

            <button className="btn btn-primary" type="submit" disabled={loading}>
              <Zap size={16} /> {loading ? "Reserving..." : "Confirm Smart Slot"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
