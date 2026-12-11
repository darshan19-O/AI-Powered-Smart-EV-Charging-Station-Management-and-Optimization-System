import { useEffect, useState, useCallback } from "react";
import { Zap, MapPin, Navigation, Sun, CalendarClock, LayoutDashboard, LogIn, LogOut } from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api";
import StationFinderView from "./components/StationFinderView";
import RouteAdvisorView from "./components/RouteAdvisorView";
import EnergyOptimizationView from "./components/EnergyOptimizationView";
import BookingsView from "./components/BookingsView";
import AdminDashboardView from "./components/AdminDashboardView";
import BookingModal from "./components/BookingModal";
import AuthModal from "./components/AuthModal";

const TABS = [
  { id: "finder", label: "Station Finder & Map", icon: MapPin },
  { id: "route", label: "Battery & Route AI", icon: Navigation },
  { id: "energy", label: "AI Demand & Solar", icon: Sun },
  { id: "bookings", label: "My Bookings", icon: CalendarClock },
  { id: "admin", label: "Admin Dashboard", icon: LayoutDashboard },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("finder");
  const [user, setUser] = useState(null);
  const [stations, setStations] = useState([]);
  const [selectedStation, setSelectedStation] = useState(null);
  const [search, setSearch] = useState("");
  const [connectorFilter, setConnectorFilter] = useState("ALL");
  const [availableOnly, setAvailableOnly] = useState(false);

  const [bookings, setBookings] = useState([]);
  const [bookingStation, setBookingStation] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [toast, setToast] = useState("");

  const loadStations = useCallback(async () => {
    try {
      const data = await api.getStations({
        search,
        connector: connectorFilter,
        availableOnly,
      });
      setStations(data.stations);
      if (!selectedStation && data.stations.length > 0) {
        setSelectedStation(data.stations[0]);
      }
    } catch (err) {
      console.error(err);
    }
  }, [search, connectorFilter, availableOnly, selectedStation]);

  const loadBookings = useCallback(async () => {
    if (!getStoredToken()) {
      setBookings([]);
      return;
    }
    try {
      const data = await api.getBookings();
      setBookings(data.bookings);
    } catch {
      setBookings([]);
    }
  }, []);

  useEffect(() => {
    if (getStoredToken()) {
      api
        .me()
        .then((res) => {
          setUser(res.user);
          if (res.user.role === "admin") {
            setActiveTab("admin");
          }
        })
        .catch(() => setStoredToken(null));
    }
  }, []);

  useEffect(() => {
    loadStations();
  }, [loadStations]);

  useEffect(() => {
    if (user && user.role !== "admin") {
      loadBookings();
    } else {
      setBookings([]);
    }
  }, [user, loadBookings]);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  const handleLogout = () => {
    setStoredToken(null);
    setUser(null);
    setBookings([]);
    setBookingStation(null);
    setActiveTab("finder");
    notify("Signed out.");
  };

  const isAdmin = user?.role === "admin";
  const visibleTabs = isAdmin
    ? TABS.filter((t) => t.id === "admin")
    : TABS.filter((t) => t.id !== "admin");

  const handleCancelBooking = async (bookingId) => {
    try {
      await api.cancelBooking(bookingId);
      notify(`Booking #${bookingId} cancelled.`);
      loadBookings();
      loadStations();
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Zap size={19} strokeWidth={2.5} />
          </div>
          <div>
            <div>VoltAI Smart EV</div>
            <div className="muted" style={{ fontSize: "0.72rem", fontWeight: 400 }}>
              AI Demand • Route • Solar • Fault ML
            </div>
          </div>
        </div>

        <nav className="nav-tabs">
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                className={`nav-btn ${activeTab === t.id ? "active" : ""}`}
                onClick={() => setActiveTab(t.id)}
              >
                <Icon size={15} /> {t.label}
              </button>
            );
          })}
        </nav>

        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
          {user ? (
            <>
              <span className="badge badge-blue">
                {user.name} ({user.role})
              </span>
              <button className="btn" onClick={handleLogout} style={{ padding: "0.4rem 0.75rem" }}>
                <LogOut size={14} /> Logout
              </button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={() => setShowAuthModal(true)}>
              <LogIn size={15} /> Sign In
            </button>
          )}
        </div>
      </header>

      <main className="main-content">
        {toast && <div className="alert alert-success">{toast}</div>}

        {!isAdmin && activeTab === "finder" && (
          <StationFinderView
            stations={stations}
            selectedStation={selectedStation}
            onSelectStation={setSelectedStation}
            search={search}
            onSearchChange={setSearch}
            connectorFilter={connectorFilter}
            onConnectorChange={setConnectorFilter}
            availableOnly={availableOnly}
            onAvailableOnlyChange={setAvailableOnly}
            onBookStation={(st) => setBookingStation(st)}
          />
        )}

        {!isAdmin && activeTab === "route" && (
          <RouteAdvisorView stations={stations} onBookStation={(st) => setBookingStation(st)} />
        )}

        {!isAdmin && activeTab === "energy" && <EnergyOptimizationView stations={stations} />}

        {!isAdmin && activeTab === "bookings" && (
          <BookingsView
            bookings={bookings}
            user={user}
            onCancelBooking={handleCancelBooking}
            onRequireAuth={() => setShowAuthModal(true)}
          />
        )}

        {isAdmin && activeTab === "admin" && (
          <AdminDashboardView
            user={user}
            stations={stations}
            onRequireAuth={() => setShowAuthModal(true)}
            onRefreshStations={loadStations}
          />
        )}
      </main>

      {!isAdmin && bookingStation && (
        <BookingModal
          station={bookingStation}
          user={user}
          onClose={() => setBookingStation(null)}
          onRequireAuth={() => {
            setBookingStation(null);
            setShowAuthModal(true);
          }}
          onBooked={(res) => {
            setBookingStation(null);
            notify(`Slot #${res.booking.id} reserved at ${res.booking.station_name} (₹${res.booking.total_cost})`);
            loadBookings();
            loadStations();
            setActiveTab("bookings");
          }}
        />
      )}

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onSuccess={(loggedInUser) => {
            setUser(loggedInUser);
            setShowAuthModal(false);
            if (loggedInUser.role === "admin") {
              setBookingStation(null);
              setActiveTab("admin");
            } else if (activeTab === "admin") {
              setActiveTab("finder");
            }
            notify(`Welcome back, ${loggedInUser.name}!`);
          }}
        />
      )}
    </div>
  );
}
