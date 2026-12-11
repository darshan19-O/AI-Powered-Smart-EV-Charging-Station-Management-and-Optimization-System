import { useState } from "react";
import { X, ShieldCheck } from "lucide-react";
import { api, setStoredToken } from "../api";

export default function AuthModal({ onClose, onSuccess }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [vehicleModel, setVehicleModel] = useState("Tata Nexon EV Max");
  const [preferredConnector, setPreferredConnector] = useState("CCS2");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function doLogin(loginEmail, loginPassword) {
    setError("");
    setLoading(true);
    try {
      const res = await api.login(loginEmail, loginPassword);
      setStoredToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (mode === "login") {
      await doLogin(email, password);
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await api.register({
        name,
        email,
        password,
        vehicle_model: vehicleModel,
        preferred_connector: preferredConnector,
      });
      setStoredToken(res.token);
      onSuccess(res.user);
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
            <ShieldCheck size={18} color="#38bdf8" />
            {mode === "login" ? "Sign In (JWT Auth)" : "Create EV Owner Account"}
          </h3>
          <button className="btn" onClick={onClose} style={{ padding: "0.3rem 0.5rem" }}>
            <X size={16} />
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
          <button
            type="button"
            className="btn"
            style={{ flex: 1 }}
            onClick={() => doLogin("owner@evsmart.com", "owner123")}
            disabled={loading}
          >
            Demo EV Owner
          </button>
          <button
            type="button"
            className="btn"
            style={{ flex: 1 }}
            onClick={() => doLogin("admin@evsmart.com", "admin123")}
            disabled={loading}
          >
            Demo Grid Admin
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
          {mode === "register" && (
            <div>
              <label className="field-label">Full Name</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
          )}

          <div>
            <label className="field-label">Email</label>
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="field-label">Password</label>
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {mode === "register" && (
            <div className="grid-2">
              <div>
                <label className="field-label">EV Model</label>
                <input
                  className="input"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Connector</label>
                <select
                  className="select"
                  value={preferredConnector}
                  onChange={(e) => setPreferredConnector(e.target.value)}
                >
                  <option value="CCS2">CCS2</option>
                  <option value="Type2">Type2</option>
                  <option value="CHAdeMO">CHAdeMO</option>
                </select>
              </div>
            </div>
          )}

          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? "Please wait..." : mode === "login" ? "Login" : "Register"}
          </button>
        </form>

        <p className="muted" style={{ textAlign: "center", marginBottom: 0 }}>
          {mode === "login" ? "New EV driver?" : "Already have an account?"}{" "}
          <button
            type="button"
            onClick={() => setMode(mode === "login" ? "register" : "login")}
            style={{
              background: "none",
              border: "none",
              color: "#38bdf8",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            {mode === "login" ? "Register" : "Sign In"}
          </button>
        </p>
      </div>
    </div>
  );
}
