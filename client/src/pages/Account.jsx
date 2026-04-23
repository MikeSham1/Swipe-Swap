import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import { api } from "../api";
import Modal from "../components/Modal";
import { IconCalendar, IconClock, IconPin, IconSwipe } from "../components/InlineIcons";
import SelectPicker from "../components/SelectPicker";
import { formatTimeRange12, formatDateMDY } from "../utils/time";

function starsHtml(rating) {
  return "⭐".repeat(Math.min(Math.round(rating || 0), 5));
}

function isTransactionRated(transaction) {
  // Only hide "Rate" if *I* have already rated (not if the other person rated).
  const ratedFlag = transaction?.has_rated_by_me;
  return ratedFlag === 1 || ratedFlag === true || ratedFlag === "1";
}

export default function Account() {
  const { user: currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const showToast = useToast();
  const mealSwipeBalanceUrl =
    "https://myhousing.hhs.ucla.edu/shib/swipes";

  const [profile, setProfile] = useState(null);
  const [myListings, setMyListings] = useState([]);
  const [myBids, setMyBids] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [stats, setStats] = useState({ listings: "-", transactions: "-", rating: "-", messages: "-" });
  const [modal, setModal] = useState(null);

  const loadProfile = async () => {
    try {
      const data = await api("/auth/me");
      const user = data?.user;
      setProfile(user);
      const txCount = user?.total_transactions;
      const ratingVal = user?.rating;
      setStats((s) => ({
        ...s,
        transactions: txCount != null && txCount !== "" ? Number(txCount) : 0,
        rating: ratingVal != null && ratingVal !== "" ? Number(ratingVal).toFixed(1) : "N/A",
      }));
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const loadMyListings = async () => {
    try {
      const data = await api("/listings/user/mine");
      const all = data.listings || [];
      setMyListings(all);
      const active = all.filter((l) => l.status === "active");
      setStats((s) => ({ ...s, listings: active.length }));
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const loadMyBids = async () => {
    try {
      const data = await api("/bids/mine");
      setMyBids(data.bids || []);
    } catch (err) {
      showToast(err.message, "error");
      setMyBids([]);
    }
  };

  const loadMyTransactions = async () => {
    try {
      const data = await api("/transactions/mine");
      setTransactions(data.transactions || []);
    } catch (err) {
      showToast(err.message, "error");
      setTransactions([]);
    }
  };

  const loadUnread = async () => {
    try {
      const data = await api("/messages/unread");
      setStats((s) => ({ ...s, messages: data.unreadCount || 0 }));
    } catch {
      setStats((s) => ({ ...s, messages: 0 }));
    }
  };

  const refreshAll = () => {
    loadProfile();
    loadMyListings();
    loadMyBids();
    loadMyTransactions();
    loadUnread();
  };

  useEffect(() => {
    refreshAll();
  }, []);

  // Poll every 5 seconds so account data stays up to date
  useEffect(() => {
    const interval = setInterval(refreshAll, 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runningBids = (() => {
    // Show one entry per listing: your highest (and newest) bid on auctions
    // that are still running (listing status active AND end time in the future).
    const now = new Date();
    const map = new Map();
    for (const b of myBids || []) {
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
  })();


  const requestDeleteListing = (id) => {
    setModal({ type: "deleteListing", listingId: id, processing: false });
  };

  const confirmDeleteListing = async () => {
    if (!modal?.listingId) return;
    setModal((m) => ({ ...m, processing: true }));
    try {
      await api(`/listings/${modal.listingId}`, { method: "DELETE" });
      setModal(null);
      showToast("Listing deleted");
      loadMyListings();
    } catch (err) {
      showToast(err.message, "error");
      setModal((m) => ({ ...m, processing: false }));
    }
  };

  const handleAcceptHighestBid = async (listingId) => {
    if (!window.confirm("Accept the highest bid and close this auction?")) return;
    try {
      const data = await api(`/bids/listing/${listingId}/accept`, { method: "POST" });
      showToast(data.message);
      loadMyListings();
      loadMyTransactions();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleAcceptOffer = async (txnId) => {
    try {
      const data = await api(`/transactions/${txnId}/accept`, { method: "POST" });
      showToast(data.message);
      loadMyTransactions();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleCompleteTxn = async (txnId) => {
    if (!window.confirm("Mark this transaction as completed?")) return;
    try {
      const data = await api(`/transactions/${txnId}/complete`, { method: "POST" });
      showToast(data.message);
      loadMyTransactions();
      loadProfile();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleRate = async (txnId) => {
    try {
      const check = await api(`/ratings/can-rate/${txnId}`);
      if (!check.canRate) {
        showToast(check.reason || "Cannot rate this transaction", "info");
        if (check.reason === "Already rated") {
          setTransactions((prev) =>
            (prev || []).map((t) =>
              t.id === txnId ? { ...t, has_been_rated: 1, has_rated_by_me: 1 } : t
            )
          );
        }
        return;
      }
    } catch (err) {
      showToast(err.message || "Unable to verify rating status", "error");
      return;
    }
    setModal({ type: "rate", txnId, rating: null, hoverRating: null, processing: false });
  };

  const confirmRate = async () => {
    setModal((m) => ({ ...m, processing: true }));
    try {
      const data = await api("/ratings", {
        method: "POST",
        body: JSON.stringify({
          transactionId: modal.txnId,
          rating: Number(modal.rating),
        }),
      });
      setModal(null);
      showToast(data.message);
      setTransactions((prev) =>
        (prev || []).map((t) =>
          t.id === modal.txnId ? { ...t, has_been_rated: 1, has_rated_by_me: 1 } : t
        )
      );
    } catch (err) {
      showToast(err.message, "error");
      setModal((m) => ({ ...m, processing: false }));
    }
  };

  const fn = profile?.first_name || "";
  const ln = profile?.last_name || "";
  const activeListings = myListings.filter((l) => l.status === "active");
  const pastListingsCount = myListings.filter((l) => l.status !== "active" && l.status !== "cancelled").length;
  const visibleActiveListings = activeListings.slice(0, 2);
  const hasMoreThan2Active = activeListings.length > 2;
  const showListingsMore = hasMoreThan2Active || pastListingsCount > 0;
  const pastTransactions = transactions.filter((t) => t.status !== "pending");
  const visibleTransactions = pastTransactions.slice(0, 4);
  const hasMoreThan4Transactions = pastTransactions.length > 4;

  return (
    <div className="container">
      <div className="profile-header" style={{ position: "relative" }}>
        <div
          style={{
            position: "absolute",
            top: "1rem",
            right: "1rem",
            display: "flex",
            gap: "0.5rem",
            alignItems: "center",
            flexWrap: "wrap",
            justifyContent: "flex-end",
          }}
        >
          <button
            className="btn btn-primary"
            style={{ padding: "0.4rem 1rem", fontSize: "0.82rem" }}
            onClick={() => window.open(mealSwipeBalanceUrl, "_blank", "noopener,noreferrer")}
          >
            Check Swipe Count
          </button>
          <button
            className="btn btn-danger"
            style={{ padding: "0.4rem 1rem", fontSize: "0.82rem" }}
            onClick={() => { logout(); navigate("/"); }}
          >
            Logout
          </button>
        </div>
        <button
          type="button"
          className="profile-avatar-wrapper"
          aria-hidden
        >
          <div className="profile-avatar">
            {fn && ln ? (fn.charAt(0) + ln.charAt(0)).toUpperCase() : "--"}
          </div>
        </button>
        <div className="profile-info">
          <h2>{profile ? `${fn} ${ln}` : "Loading..."}</h2>
          <p>{profile?.email || ""}</p>
          <div className="profile-rating">
            {profile?.rating ? (
              <>
                <span className="stars">{starsHtml(profile.rating)}</span>
                <span>({profile.rating.toFixed(1)} / 5.0)</span>
              </>
            ) : (
              <span>No ratings yet</span>
            )}
            <span style={{ marginLeft: "1rem" }}>{profile?.total_transactions || 0} transactions</span>
          </div>
        </div>
      </div>

      <div className="stats-grid">
        <Link to="/messages" className="stat-card stat-card--link" style={{ textDecoration: "none", color: "inherit" }}>
          <div className="stat-value">{stats.messages}</div>
          <div className="stat-label">Unread Messages</div>
        </Link>
        <div className="stat-card">
          <div className="stat-value">{stats.listings}</div>
          <div className="stat-label">Active Listings</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">
            {(() => {
              const u = profile ?? currentUser;
              return u != null ? (u.total_transactions ?? 0) : stats.transactions;
            })()}
          </div>
          <div className="stat-label">Total Transactions</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">
            {(() => {
              const u = profile ?? currentUser;
              return u != null
                ? (u.rating != null && u.rating > 0 ? Number(u.rating).toFixed(1) : "N/A")
                : stats.rating;
            })()}
          </div>
          <div className="stat-label">Average Rating</div>
        </div>
      </div>

      <div className="account-section-panel" style={{ marginTop: "2rem" }}>
        <div className="section-header" style={{ marginBottom: "0.75rem" }}>
          <h2>Current Listings ({activeListings.length})</h2>
        </div>
        {activeListings.length === 0 ? (
          <div className="empty-state" style={{ padding: "1.5rem 1.5rem 1rem" }}>
            <h3>No listings yet</h3>
            <p>Create your first listing to start selling swipes!</p>
          </div>
        ) : (
          <div className="listing-grid">
            {visibleActiveListings.map((l) => {
              const isAuction = l.type === "auction";
              const price = isAuction ? l.current_bid : l.price;
              const statusBadge = <span className="badge badge-success">Active</span>;

              return (
                <div className="listing-card" key={l.id}>
                  <div className="listing-header">
                    <span className={`listing-type ${isAuction ? "auction" : "buy-now"}`}>
                      {isAuction ? "Auction" : "Buy Now"}
                    </span>
                    <span className="listing-price">
                      ${price}
                      <span className="listing-price-unit">/swipe</span>
                    </span>
                  </div>
                  <div className="listing-info">
                    <p><IconPin className="listing-info-icon listing-info-icon--pin" /><strong>{l.dining_hall}</strong></p>
                    <p><IconClock className="listing-info-icon listing-info-icon--clock" />{formatTimeRange12(l.start_time, l.end_time)}</p>
                    <p><IconCalendar className="listing-info-icon listing-info-icon--calendar" />{formatDateMDY(l.date)}</p>
                    {typeof l.quantity === "number" && (
                      <p><IconSwipe className="listing-info-icon listing-info-icon--swipe" />{l.quantity} {l.quantity === 1 ? "swipe" : "swipes"}</p>
                    )}
                    <p>Status: {statusBadge}</p>
                  </div>
                  {l.status === "active" && (
                    <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
                      <button
                        className="btn btn-secondary"
                        style={{ flex: 1, padding: "0.6rem" }}
                        type="button"
                        onClick={() => navigate("/create-listing", { state: { mode: "edit", listing: l } })}
                      >
                        Edit Listing
                      </button>
                      {isAuction && (
                        <button className="btn btn-primary" style={{ flex: 1, padding: "0.6rem" }} onClick={() => handleAcceptHighestBid(l.id)}>
                          Accept Highest Bid
                        </button>
                      )}
                      <button className="btn btn-danger" style={{ flex: 1, padding: "0.6rem" }} onClick={() => requestDeleteListing(l.id)}>
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {activeListings.length === 0 ? (
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap", marginTop: "1.25rem" }}>
            <Link to="/create-listing" className="btn btn-secondary">Create New Listing</Link>
          </div>
        ) : hasMoreThan2Active || showListingsMore ? (
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap", marginTop: "1.25rem" }}>
            <Link to="/account/listings" state={{ tab: "active" }} className="btn btn-primary">
              Show More
            </Link>
          </div>
        ) : null}
      </div>

      <div className="account-section-panel" style={{ marginTop: "2rem" }}>
        <div className="section-header">
          <h2>Actively Bidding ({runningBids.length})</h2>
        </div>

        {runningBids.length === 0 ? (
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
                      <span><IconClock className="listing-info-icon listing-info-icon--clock" /> {formatTimeRange12(b.start_time, b.end_time, "–")}</span>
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

      <div className="account-section-panel" style={{ marginTop: "2rem" }}>
        <div className="section-header">
          <h2>Past Transactions ({pastTransactions.length})</h2>
        </div>
        {pastTransactions.length === 0 ? (
          <div className="empty-state">
            <h3>No transactions yet</h3>
            <p>Buy or sell a swipe to see your transaction history here.</p>
          </div>
        ) : (
          <div className="transaction-list">
            {visibleTransactions.map((t) => {
              const isBuyer = currentUser && t.buyer_id === currentUser.id;
              const label = isBuyer ? `Bought Swipe at ${t.dining_hall}` : `Sold Swipe at ${t.dining_hall}`;

              return (
                <div
                  className="transaction-item"
                  key={t.id}
                  style={{ flexDirection: "row", alignItems: "center" }}
                >
                  <div className="transaction-details">
                    <strong>{label}</strong>
                    <div className="transaction-date">
                      {formatDateMDY(t.date)} &middot; {t.status} &middot; {isBuyer ? `with ${t.seller_name}` : `with ${t.buyer_name}`}
                    </div>
                    <div
                      className="transaction-amount"
                      style={isBuyer ? { color: "var(--danger)" } : { color: "var(--money-stroke)" }}
                    >
                      {isBuyer ? "-" : "+"}${t.amount.toFixed(2)}
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.75rem",
                      marginLeft: "auto",
                    }}
                  >
                    {t.status === "accepted" && (
                      <>
                        <button
                          className="btn btn-primary"
                          style={{ padding: "0.4rem 1rem", fontSize: "0.85rem" }}
                          onClick={() => handleCompleteTxn(t.id)}
                          disabled={!!t.has_marked_complete_by_me}
                          title={t.has_marked_complete_by_me ? "Waiting for the other person to confirm completion" : "Mark this transaction as completed"}
                        >
                          {t.has_marked_complete_by_me ? "Waiting..." : "Mark Complete"}
                        </button>
                      </>
                    )}
                    {t.status === "completed" && !isTransactionRated(t) && (
                      <button className="btn btn-secondary" style={{ padding: "0.4rem 1rem", fontSize: "0.85rem" }} onClick={() => handleRate(t.id)}>
                        Rate
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {hasMoreThan4Transactions && (
          <div style={{ textAlign: "center", marginTop: "1.25rem" }}>
            <Link to="/account/transactions" className="btn btn-primary">Show More</Link>
          </div>
        )}
      </div>


      {modal?.type === "rate" && (
        <Modal
          title="Rate This Transaction"
          onClose={() => setModal(null)}
          onConfirm={confirmRate}
          confirmText={modal.processing ? "Submitting..." : "Confirm"}
          confirmDisabled={modal.processing || !modal.rating}
        >
          <div className="form-group">
            <label>Rating</label>
            <div className="rating-stars-row">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`rating-star ${
                    (modal.hoverRating != null ? modal.hoverRating : modal.rating) >= value
                      ? "rating-star--active"
                      : ""
                  }`}
                  onClick={() => setModal((m) => ({ ...m, rating: value }))}
                  onMouseEnter={() => setModal((m) => ({ ...m, hoverRating: value }))}
                  onMouseLeave={() => setModal((m) => ({ ...m, hoverRating: null }))}
                  aria-label={`${value} star${value > 1 ? "s" : ""}`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {modal?.type === "deleteListing" && (
        <Modal
          title="Delete Listing"
          onClose={() => setModal(null)}
          onConfirm={confirmDeleteListing}
          confirmText={modal.processing ? "Deleting..." : "Delete"}
          confirmClassName="btn btn-danger"
          confirmDisabled={modal.processing}
          cancelText="Keep Listing"
        >
          <p>This will permanently delete your listing. This action cannot be undone.</p>
        </Modal>
      )}
    </div>
  );
}
