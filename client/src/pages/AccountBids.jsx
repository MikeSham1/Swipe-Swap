import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useToast } from "../components/Toast";
import { api } from "../api";
import { IconCalendar, IconClock, IconPin } from "../components/InlineIcons";
import { formatTimeRange12, formatDateMDY } from "../utils/time";

export default function AccountBids() {
  const navigate = useNavigate();
  const showToast = useToast();
  const [bids, setBids] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async (options = {}) => {
    if (!options.silent) setLoading(true);
    try {
      const data = await api("/bids/mine");
      setBids(data.bids || []);
    } catch (err) {
      if (!options.silent) showToast(err.message, "error");
      setBids([]);
    } finally {
      if (!options.silent) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll every 5 seconds so bid status and current bid amounts stay up to date
  useEffect(() => {
    const interval = setInterval(() => load({ silent: true }), 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runningBids = useMemo(() => {
    const now = new Date();
    const map = new Map();
    for (const b of bids || []) {
      if (b.listing_status !== "active") continue;
      if (b.date && b.end_time) {
        const endDt = new Date(`${b.date}T${b.end_time}:00`);
        if (!Number.isNaN(endDt.getTime()) && endDt <= now) continue;
      }
      const prev = map.get(b.listing_id);
      if (!prev) {
        map.set(b.listing_id, b);
        continue;
      }
      const prevAmt = Number(prev.amount);
      const nextAmt = Number(b.amount);
      if (Number.isFinite(nextAmt) && (!Number.isFinite(prevAmt) || nextAmt > prevAmt)) {
        map.set(b.listing_id, b);
        continue;
      }
      if (nextAmt === prevAmt && String(b.created_at || "") > String(prev.created_at || "")) {
        map.set(b.listing_id, b);
      }
    }
    return Array.from(map.values()).sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  }, [bids]);

  return (
    <div className="container">
      <div className="page-header">
        <h1>Actively Bidding</h1>
        <p>Your active bids on auctions that are still running</p>
      </div>

      <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap", marginBottom: "1.25rem" }}>
        <Link to="/account" className="btn btn-secondary">
          Back
        </Link>
      </div>

      {loading ? (
        <div className="empty-state"><p>Loading...</p></div>
      ) : runningBids.length === 0 ? (
        <div className="empty-state">
          <h3>No active bids</h3>
          <p>Place a bid on an auction to see it here while it’s still running.</p>
        </div>
      ) : (
        <div className="transaction-list">
          {runningBids.map((b) => {
            const yourBid = Number(b.amount);
            const currentBid = Number(b.current_bid);
            const reserve = b.reserve_price == null ? null : Number(b.reserve_price);
            const isHighest = Number.isFinite(yourBid) && Number.isFinite(currentBid) && yourBid === currentBid;
            const reserveMet = reserve == null || (!Number.isNaN(currentBid) && currentBid >= reserve);

            return (
              <div
                className="transaction-item"
                key={b.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate("/listings", { state: { type: "auction", scrollToId: b.listing_id } })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate("/listings", { state: { type: "auction", scrollToId: b.listing_id } });
                  }
                }}
                style={{ cursor: "pointer" }}
                title="Open listing"
              >
                <div className="transaction-details">
                  <strong>Auction Bid — {b.dining_hall}</strong>
                  <div className="transaction-date" style={{ display: "grid", gap: "0.25rem" }}>
                    <span><IconPin className="listing-info-icon listing-info-icon--pin" /> {b.dining_hall}</span>
                    <span><IconClock className="listing-info-icon listing-info-icon--clock" /> {formatTimeRange12(b.start_time, b.end_time, " – ")}</span>
                    <span><IconCalendar className="listing-info-icon listing-info-icon--calendar" /> {formatDateMDY(b.date)}</span>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
                  <span className="badge" style={isHighest ? { background: "rgba(var(--success-rgb), 0.12)", border: "1px solid rgba(var(--success-rgb), 0.25)", color: "var(--success)" } : {}}>
                    {isHighest ? "Highest" : "Outbid"}
                  </span>
                  <div className="transaction-amount">
                    ${Number.isFinite(currentBid) ? currentBid.toFixed(2) : "-"}
                  </div>
                  <div style={{ fontSize: "0.85rem", color: "var(--text-muted)", minWidth: 140, textAlign: "right" }}>
                    <div style={{ color: reserveMet ? "var(--text-muted)" : "var(--warning)" }}>
                      {reserveMet ? "Reserve met" : "Reserve not met"}
                    </div>
                    <div>
                      Your bid: ${Number.isFinite(yourBid) ? yourBid.toFixed(2) : "-"}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

