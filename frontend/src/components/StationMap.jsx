import { useEffect, useRef } from "react";
import L from "leaflet";

export default function StationMap({
  stations = [],
  selectedStationId = null,
  onSelectStation,
  userLocation = null,
  routeWaypoints = null,
  pickedLocation = null,
  focusPicked = false,
  onMapClick = null,
  height = 480,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const mapClickHandlerRef = useRef(onMapClick);
  mapClickHandlerRef.current = onMapClick;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([12.9716, 77.6246], 11);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    map.on("click", (e) => {
      if (mapClickHandlerRef.current) {
        mapClickHandlerRef.current({ lat: e.latlng.lat, lon: e.latlng.lng });
      }
    });

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds = [];

    stations.forEach((st) => {
      const avail = st.availability?.available || 0;
      const isSelected = st.id === selectedStationId;
      const color = avail === 0 ? "#ef4444" : avail <= 1 ? "#f59e0b" : "#10b981";

      const marker = L.circleMarker([st.latitude, st.longitude], {
        radius: isSelected ? 12 : 9,
        color: isSelected ? "#ffffff" : color,
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.9,
      });

      const price = st.live_ai?.pricing?.dynamic_price_per_kwh ?? st.base_price_per_kwh;
      marker.bindPopup(`
        <div style="min-width:190px;font-family:Inter,sans-serif;color:#0f172a">
          <strong>${st.name}</strong><br/>
          <span style="font-size:12px;color:#475569">${st.address}</span><br/>
          <div style="margin-top:6px;font-size:12px">
            <b>Available:</b> ${avail}/${st.availability?.total || 0} chargers<br/>
            <b>Dynamic Price:</b> ₹${price}/kWh<br/>
            <b>Crowding:</b> ${st.live_ai?.crowding_level || "Normal"}
          </div>
        </div>
      `);

      marker.on("click", () => {
        if (onSelectStation) onSelectStation(st);
      });

      marker.addTo(group);
      bounds.push([st.latitude, st.longitude]);
    });

    if (userLocation) {
      L.circleMarker([userLocation.lat, userLocation.lon], {
        radius: 8,
        color: "#ffffff",
        weight: 2,
        fillColor: "#38bdf8",
        fillOpacity: 1,
      })
        .bindPopup("<b>Your Current Location</b>")
        .addTo(group);
      bounds.push([userLocation.lat, userLocation.lon]);
    }

    if (routeWaypoints && routeWaypoints.length >= 2) {
      const latlngs = routeWaypoints.map((w) => [w.lat, w.lon]);
      L.polyline(latlngs, {
        color: "#38bdf8",
        weight: 4,
        dashArray: "8 6",
      }).addTo(group);

      routeWaypoints.forEach((wp, idx) => {
        if (idx === routeWaypoints.length - 1) {
          L.circleMarker([wp.lat, wp.lon], {
            radius: 9,
            color: "#ffffff",
            weight: 2,
            fillColor: "#a78bfa",
            fillOpacity: 1,
          })
            .bindPopup(`<b>${wp.label}</b>`)
            .addTo(group);
        }
        bounds.push([wp.lat, wp.lon]);
      });
    }

    if (pickedLocation) {
      L.circleMarker([pickedLocation.lat, pickedLocation.lon], {
        radius: 10,
        color: "#ffffff",
        weight: 3,
        fillColor: "#a78bfa",
        fillOpacity: 0.95,
      })
        .bindPopup(`<b>${pickedLocation.label || "Selected Location"}</b>`)
        .addTo(group)
        .openPopup();
      if (focusPicked) {
        map.setView([pickedLocation.lat, pickedLocation.lon], Math.max(map.getZoom(), 14), { animate: true });
      }
      bounds.push([pickedLocation.lat, pickedLocation.lon]);
    }

    if (bounds.length > 0 && !selectedStationId && !pickedLocation) {
      map.fitBounds(bounds, { padding: [35, 35], maxZoom: 13 });
    }
  }, [stations, selectedStationId, userLocation, routeWaypoints, pickedLocation, focusPicked, onSelectStation]);

  return <div ref={containerRef} className="map-box" style={{ height, cursor: onMapClick ? "crosshair" : "grab" }} />;
}
