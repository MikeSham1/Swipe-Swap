import { api } from "../api";
import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { formatDateMDY, formatTimeRange12 } from "../utils/time";
import { IconCalendar, IconClock, IconPin, IconSwipe } from "../components/InlineIcons";

export default function Messages() {
  const { user: currentUser } = useAuth();
  const [channels, setChannels] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [openMenuChannelId, setOpenMenuChannelId] = useState(null);
  const menuRef = useRef(null);

  async function loadChannels() {
    try {
      const data = await api("/messages/channels");
      setChannels(data.channels || []);
      setStatus("success");
    } catch (err) {
      console.error(err);
      setError(err.message);
      setStatus("error");
    }
  }

  useEffect(() => {
    loadChannels();
  }, []);

  // Poll for real-time updates so sent messages and new messages appear without refresh
  useEffect(() => {
    const interval = setInterval(loadChannels, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    function onChannelsUpdated() {
      loadChannels();
    }
    window.addEventListener("messages-channels-updated", onChannelsUpdated);
    return () => window.removeEventListener("messages-channels-updated", onChannelsUpdated);
  }, []);

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpenMenuChannelId(null);
      }
    }
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  async function handleMarkRead(channelId) {
    setOpenMenuChannelId(null);
    try {
      await api(`/messages/channels/${channelId}/read`, { method: "POST" });
      await loadChannels();
      window.dispatchEvent(new CustomEvent("messages-unread-changed"));
    } catch (err) {
      console.error(err);
    }
  }

  async function handleMarkUnread(channelId) {
    setOpenMenuChannelId(null);
    try {
      await api(`/messages/channels/${channelId}/unread`, { method: "POST" });
      await loadChannels();
      window.dispatchEvent(new CustomEvent("messages-unread-changed"));
    } catch (err) {
      console.error(err);
    }
  }

  const unreadCount = (channels || []).filter((ch) => (ch.unread_count || 0) > 0 || ch.marked_unread_by_me).length;
  // Hide completed conversations by default, but ALWAYS show them if they still have unread
  // messages (or the user explicitly marked them unread). Otherwise the badge count can be
  // non-zero while the list appears empty.
  const visibleChannels = (channels || []).filter((ch) => (
    ch.transaction_status !== "completed"
    || (ch.unread_count || 0) > 0
    || ch.marked_unread_by_me
  ));

  return (
    <div className="container container--no-gradient">
      <div className="account-section-panel" style={{ marginTop: 0 }}>
        <div className="section-header" style={{ marginBottom: "1.5rem" }}>
          <h2>Messages ({unreadCount})</h2>
        </div>

      {status === "loading" && (
        <div className="empty-state">
          <p>Loading conversations...</p>
        </div>
      )}

      {status === "error" && (
        <div className="empty-state">
          <h3>Something went wrong</h3>
          <p>{error}</p>
        </div>
      )}

      {status === "success" && visibleChannels.length === 0 && (
        <div className="empty-state">
          <h3>No messages</h3>
          <p>Your conversations will appear here.</p>
        </div>
      )}

      {status === "success" && visibleChannels.length > 0 && (
        <div className="transaction-list">
          {visibleChannels.map((channel) => {
            const otherUserName =
              channel.user1_name || channel.user2_name || "Conversation";
            const isUnread = (channel.unread_count || 0) > 0 || channel.marked_unread_by_me;
            const isMenuOpen = openMenuChannelId === channel.id;
            const dateStr = channel.date ? formatDateMDY(channel.date) : "";
            const timeStr = formatTimeRange12(channel.start_time, channel.end_time);
            const hasEventBanner = !!channel.dining_hall && !!dateStr && !!timeStr;
            const qtyNum = Number(channel.quantity);
            const qty = Number.isFinite(qtyNum) ? qtyNum : null;
            const qtyLabel = qty == null ? "" : `${qty} ${qty === 1 ? "swipe" : "swipes"}`;

            return (
              <div
                key={channel.id}
                className={`transaction-item messages-channel-item ${isUnread ? "messages-channel-item--unread" : ""}`}
                ref={isMenuOpen ? menuRef : undefined}
              >
                <Link
                  to={`/messages/${channel.id}`}
                  style={{ flex: 1, textDecoration: "none", color: "inherit", minWidth: 0 }}
                >
                  <div className="transaction-details">
                    <strong>{otherUserName}</strong>
                    {hasEventBanner && (
                      <div className="messages-event-line">
                        <div className="conversation-meetup-details messages-event-line__details">
                          <span className="conversation-meetup-item">
                            <IconPin className="conversation-meetup-icon conversation-meetup-icon--pin" />
                            {channel.dining_hall}
                          </span>
                          <span className="conversation-meetup-item">
                            <IconClock className="conversation-meetup-icon conversation-meetup-icon--clock" />
                            {timeStr}
                          </span>
                          <span className="conversation-meetup-item">
                            <IconCalendar className="conversation-meetup-icon conversation-meetup-icon--calendar" />
                            {dateStr}
                          </span>
                          {qtyLabel && (
                            <span className="conversation-meetup-item">
                              <IconSwipe className="conversation-meetup-icon conversation-meetup-icon--swipe" />
                              {qtyLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </Link>
                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", position: "relative" }}>
                  <button
                    type="button"
                    className="messages-channel-menu-btn"
                    onClick={(e) => { e.preventDefault(); setOpenMenuChannelId((id) => (id === channel.id ? null : channel.id)); }}
                    aria-label="Options"
                    aria-expanded={isMenuOpen}
                  >
                    <span className="messages-channel-menu-dots">⋯</span>
                  </button>
                  {isMenuOpen && (
                    <div className="messages-channel-dropdown">
                      {isUnread ? (
                        <button type="button" onClick={() => handleMarkRead(channel.id)}>
                          Mark as read
                        </button>
                      ) : (
                        <button type="button" onClick={() => handleMarkUnread(channel.id)}>
                          Mark as unread
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
}
