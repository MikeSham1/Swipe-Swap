import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../api";

function initialsFromUser(user) {
  const fn = (user?.first_name || user?.firstName || "").trim();
  const ln = (user?.last_name || user?.lastName || "").trim();
  const initials = (fn && ln)
    ? (fn[0] + ln[0]).toUpperCase()
    : (fn ? fn[0].toUpperCase() : (user?.email ? user.email[0].toUpperCase() : "U"));
  return initials;
}

export default function Navbar() {
  const { isAuthenticated, logout, user } = useAuth();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    async function loadUnread() {
      if (!isAuthenticated) {
        setUnreadCount(0);
        return;
      }

      try {
        const data = await api("/messages/unread");
        setUnreadCount(data.unreadChannelCount ?? 0);
      } catch (err) {
        console.error("Failed to load unread count:", err);
      }
    }

    loadUnread();
    if (isAuthenticated) {
      const interval = setInterval(loadUnread, 5000);
      const onMessagesUpdated = () => loadUnread();
      window.addEventListener("messages-unread-changed", onMessagesUpdated);
      return () => {
        clearInterval(interval);
        window.removeEventListener("messages-unread-changed", onMessagesUpdated);
      };
    }
  }, [isAuthenticated]);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <nav className="navbar">
      <Link to="/" className="logo-link">
        <h1>Bruin Swipe Swap</h1>
      </Link>
      <ul className="nav-links">
        {!isAuthenticated && (
          <li>
            <NavLink to="/" end>Home</NavLink>
          </li>
        )}
        {isAuthenticated ? (
          <>
            <li>
              <NavLink to="/listings">Buy</NavLink>
            </li>
            <li>
              <NavLink to="/create-listing">Sell</NavLink>
            </li>
            <li>
              <NavLink
                to="/messages"
                className={unreadCount > 0 ? "messages-link--unread" : undefined}
              >
                Messages{unreadCount > 0 ? ` (${unreadCount})` : ""}
              </NavLink>
            </li>
            <li>
              <NavLink to="/menu">Menu</NavLink>
            </li>
            <li>
              <NavLink
                to="/search"
                aria-label="Search"
                title="Search"
                className={({ isActive }) => `nav-icon-link${isActive ? " active" : ""}`}
              >
                <svg className="nav-icon-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path
                    d="M10.5 3.5a7 7 0 1 1 0 14a7 7 0 0 1 0-14Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                  <path
                    d="M16 16l4.5 4.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/account"
                aria-label="Account"
                title="Account"
                className={({ isActive }) => `nav-icon-link nav-account-link${isActive ? " active" : ""}`}
              >
                <span className="nav-avatar-fallback" aria-hidden="true">
                  {initialsFromUser(user)}
                </span>
              </NavLink>
            </li>
          </>
        ) : (
          <li>
            <NavLink to="/login" className="btn btn-primary" style={{ padding: "0.45rem 1.1rem", fontSize: "0.85rem" }}>
              Sign In
            </NavLink>
          </li>
        )}
      </ul>
    </nav>
  );
}
