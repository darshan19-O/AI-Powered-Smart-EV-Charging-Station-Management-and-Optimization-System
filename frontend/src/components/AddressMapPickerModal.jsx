import { useState } from "react";
import { MapPin, Search, X, Check } from "lucide-react";
import StationMap from "./StationMap";

export default function AddressMapPickerModal({
  stations = [],
  initialPin,
  initialAddress = "",
  initialCity = "Bengaluru",
  onConfirm,
  onClose,
}) {
  const [pin, setPin] = useState(initialPin || { lat: 12.9716, lon: 77.6246, label: "New Station Pin" });
  const [address, setAddress] = useState(initialAddress);
  const [city, setCity] = useState(initialCity);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [focusPicked, setFocusPicked] = useState(false);

  async function reverseGeocode(lat, lon) {
    setResolving(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`
      );
      if (res.ok) {
        const data = await res.json();
        const addr = data.address || {};
        const roadPart = [addr.road, addr.suburb || addr.neighbourhood].filter(Boolean).join(", ");
        const cleanAddress = roadPart || data.display_name?.split(",").slice(0, 3).join(", ") || "";
        const detectedCity = addr.city || addr.town || addr.state_district || city;
        if (cleanAddress) setAddress(cleanAddress);
        if (detectedCity) setCity(detectedCity);
        setPin({ lat, lon, label: cleanAddress || "Pinned Station Location" });
        return;
      }
    } catch {
      // Fallback below if offline or Nominatim unavailable
    } finally {
      setResolving(false);
    }
    setPin({ lat, lon, label: address || "Pinned Station Location" });
  }

  async function handleSearchPlace(e) {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(searchQuery)}`
      );
      if (res.ok) {
        const items = await res.json();
        if (items.length > 0) {
          const hit = items[0];
          const lat = parseFloat(hit.lat);
          const lon = parseFloat(hit.lon);
          const shortAddr = hit.display_name.split(",").slice(0, 3).join(", ");
          setAddress(shortAddr);
          setFocusPicked(true);
          setPin({ lat, lon, label: shortAddr });
        }
      }
    } catch {
      // ignore network error
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ maxWidth: "760px" }}>
        <div className="card-header">
          <h3 className="card-title">
            <MapPin size={18} color="#a78bfa" /> Pick New Station Address on Map
          </h3>
          <button className="btn" onClick={onClose} style={{ padding: "0.3rem 0.5rem" }}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSearchPlace} style={{ display: "flex", gap: "0.5rem", marginBottom: "0.75rem" }}>
          <div style={{ position: "relative", flex: 1 }}>
            <Search
              size={15}
              style={{ position: "absolute", left: "0.75rem", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }}
            />
            <input
              className="input"
              style={{ paddingLeft: "2.2rem" }}
              placeholder="Search neighborhood, street, or landmark (e.g. HSR Layout Bengaluru)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button className="btn" type="submit" disabled={searching}>
            {searching ? "Finding..." : "Find on Map"}
          </button>
        </form>

        <StationMap
          stations={stations}
          pickedLocation={pin}
          focusPicked={focusPicked}
          onMapClick={(coords) => {
            setFocusPicked(false);
            reverseGeocode(coords.lat, coords.lon);
          }}
          height={370}
        />

        <div className="grid-2" style={{ marginTop: "0.85rem" }}>
          <div>
            <label className="field-label">
              Selected Address {resolving ? "(resolving from map...)" : ""}
            </label>
            <input
              className="input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Click on the map or type street address"
            />
          </div>
          <div>
            <label className="field-label">City</label>
            <input className="input" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
          <span className="muted" style={{ fontSize: "0.82rem" }}>
            Click anywhere on the map to move the purple station pin.
          </span>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onConfirm({ pin, address, city })}
            >
              <Check size={15} /> Confirm Location
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
