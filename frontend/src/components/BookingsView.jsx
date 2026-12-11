import { CalendarClock, XCircle } from "lucide-react";

export default function BookingsView({ bookings, user, onCancelBooking, onRequireAuth }) {
  if (!user) {
    return (
      <div className="card" style={{ textAlign: "center", padding: "2.5rem" }}>
        <h3>Sign in to manage your Smart Slot Bookings</h3>
        <p className="muted">Reserve EV chargers in advance with locked-in dynamic AI pricing.</p>
        <button className="btn btn-primary" onClick={onRequireAuth}>
          Sign In / Demo Login
        </button>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="card-title">
          <CalendarClock size={18} color="#10b981" /> {user.role === "admin" ? "All System Reservations" : "My Charging Reservations"}
        </h3>
        <span className="muted">{bookings.length} total</span>
      </div>

      {bookings.length === 0 ? (
        <p className="muted">No reservations yet. Pick a station from the Station Finder to reserve a slot.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Station</th>
                <th>Charger</th>
                <th>Start Time</th>
                <th>Duration / Energy</th>
                <th>Rate &amp; Total</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td>#{b.id}</td>
                  <td><strong>{b.station_name}</strong></td>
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
                  <td>
                    {b.status === "confirmed" && (
                      <button
                        className="btn btn-danger"
                        style={{ padding: "0.3rem 0.65rem", fontSize: "0.78rem" }}
                        onClick={() => onCancelBooking(b.id)}
                      >
                        <XCircle size={13} /> Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
