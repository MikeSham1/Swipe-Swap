import { useState, useEffect, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import { api } from "../api";
import Modal from "../components/Modal";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { IconCalendar, IconCash, IconClock, IconCoin, IconNote, IconPin, IconSwipe } from "../components/InlineIcons";
import SelectPicker from "../components/SelectPicker";
import { normalizeMoneyInput } from "../utils/money";
import { formatTimeRange12, formatDateMDY } from "../utils/time";

function starsHtml(rating) {
  return "⭐".repeat(Math.min(Math.round(rating || 0), 5));
}

export default function Listings() {
  const { user } = useAuth();
  const showToast = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState(null);
  const [quickDiningHall, setQuickDiningHall] = useState("");
  const [modal, setModal] = useState(null);
  const pendingScrollToIdRef = useRef(null);

  const loadListings = async (type, options = {}) => {
    if (!options.silent) setLoading(true);
    try {
      const params = type ? `?type=${type}` : "";
      const data = await api(`/listings${params}`);
      setListings(data.listings);
    } catch (err) {
      if (!options.silent) showToast(err.message, "error");
      setListings([]);
    } finally {
      if (!options.silent) setLoading(false);
    }
  };

  // Poll every 5 seconds so auction bids and listings stay up to date
  useEffect(() => {
    const interval = setInterval(() => {
      loadListings(activeFilter, { silent: true });
    }, 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilter]);

  useEffect(() => {
    const initType = location.state?.type;
    const scrollToId = location.state?.scrollToId;
    pendingScrollToIdRef.current = scrollToId ? `listing-${scrollToId}` : null;

    setQuickDiningHall("");
    setActiveFilter(initType || null);
    loadListings(initType);
    // Intentionally only on mount; we use route state as initial intent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const targetId = pendingScrollToIdRef.current;
    if (!targetId) return;
    if (loading) return;

    const el = document.getElementById(targetId);
    if (el) {
      requestAnimationFrame(() => {
        el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      });
      pendingScrollToIdRef.current = null;
    }
  }, [loading, listings]);

  useEffect(() => {
    if (quickDiningHall && !listings.some((l) => l?.dining_hall === quickDiningHall)) {
      setQuickDiningHall("");
    }
  }, [listings, quickDiningHall]);

  const handleFilter = (type) => {
    setActiveFilter(type || null);
    loadListings(type);
  };

  const handleBuyNow = (listing) => {
    setModal({
      type: "buyNow",
      listing,
      payment: "Venmo",
      processing: false,
    });
  };

  const confirmBuyNow = async () => {
    setModal((m) => ({ ...m, processing: true }));
    try {
      const data = await api("/transactions/buy-now", {
        method: "POST",
        body: JSON.stringify({ listingId: modal.listing.id, paymentMethod: modal.payment }),
      });
      setModal(null);
      showToast(data.message);
      loadListings(activeFilter);
      if (data?.channelId) {
        window.dispatchEvent(new CustomEvent("messages-channels-updated"));
        navigate(`/messages/${data.channelId}`);
      }
    } catch (err) {
      showToast(err.message, "error");
      setModal((m) => ({ ...m, processing: false }));
    }
  };

  const handleNegotiate = (listing) => {
    setModal({
      type: "negotiate",
      listing,
      offer: normalizeMoneyInput(listing.price),
      processing: false,
    });
  };

  const confirmNegotiate = async () => {
    setModal((m) => ({ ...m, processing: true }));
    try {
      const data = await api("/transactions/negotiate", {
        method: "POST",
        body: JSON.stringify({
          listingId: modal.listing.id,
          offerAmount: parseFloat(modal.offer),
        }),
      });
      setModal(null);
      showToast(data.message);
    } catch (err) {
      showToast(err.message, "error");
      setModal((m) => ({ ...m, processing: false }));
    }
  };

  const handlePlaceBid = (listing) => {
    const currentBid = listing.current_bid || 0;
    setModal({
      type: "bid",
      listing,
      amount: (currentBid + 0.5).toFixed(2),
      processing: false,
    });
  };

  const confirmBid = async () => {
    setModal((m) => ({ ...m, processing: true }));
    try {
      const data = await api(`/bids/listing/${modal.listing.id}`, {
        method: "POST",
        body: JSON.stringify({ amount: parseFloat(modal.amount) }),
      });
      setModal(null);
      showToast(data.message);
      loadListings(activeFilter);
    } catch (err) {
      showToast(err.message, "error");
      setModal((m) => ({ ...m, processing: false }));
    }
  };

  const handleViewBids = async (listingOrId) => {
    const listingId = typeof listingOrId === "string" ? listingOrId : listingOrId?.id;
    try {
      const data = await api(`/bids/listing/${listingId}`);
      const listing =
        typeof listingOrId === "string"
          ? listings.find((l) => l.id === listingId)
          : listingOrId;
      setModal({ type: "viewBids", listing, bids: data.bids, currentBid: data.currentBid });
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const requestDeleteListing = (listingId) => {
    setModal({ type: "deleteListing", listingId, processing: false });
  };

  const confirmDeleteListing = async () => {
    if (!modal?.listingId) return;
    setModal((m) => ({ ...m, processing: true }));
    try {
      await api(`/listings/${modal.listingId}`, { method: "DELETE" });
      setModal(null);
      showToast("Listing deleted");
      loadListings(activeFilter);
    } catch (err) {
      showToast(err.message, "error");
      setModal((m) => ({ ...m, processing: false }));
    }
  };

  const handleEditListing = (listing) => {
    navigate("/create-listing", { state: { mode: "edit", listing } });
  };

  const diningHallOptions = Array.from(
    new Set(listings.map((l) => l?.dining_hall).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  // Frontend safety net: hide listings whose end time is already past
  // (based on Pacific/local time), so expired auctions/slots don't show up
  // in the main browse view even if the backend row is still marked active.
  const now = new Date();
  const nonExpiredListings = listings.filter((l) => {
    if (!l?.date || !l?.end_time) return true;
    const endDt = new Date(`${l.date}T${l.end_time}:00`);
    if (Number.isNaN(endDt.getTime())) return true;
    return endDt > now;
  });

  const visibleListings = quickDiningHall
    ? nonExpiredListings.filter((l) => l?.dining_hall === quickDiningHall)
    : nonExpiredListings;

  return (
    <div className="container">
      <div className="page-header">
        <h1>Browse Available Swipes</h1>
        <p>Find and purchase meal swipes from UCLA students</p>
      </div>

      <div style={{ marginBottom: "2rem" }}>
        <div style={{ display: "flex", gap: "1rem", marginBottom: "1rem", flexWrap: "wrap", justifyContent: "center" }}>
          <button className={`btn ${!activeFilter ? "btn-primary" : "btn-secondary"}`} onClick={() => handleFilter()}>All Listings</button>
          <button className={`btn ${activeFilter === "buy-now" ? "btn-primary" : "btn-secondary"}`} onClick={() => handleFilter("buy-now")}>Buy Now Only</button>
          <button className={`btn ${activeFilter === "auction" ? "btn-primary" : "btn-secondary"}`} onClick={() => handleFilter("auction")}>Auctions Only</button>
          <Link to="/search" className="btn btn-secondary">Advanced Search</Link>
        </div>

        <div className="filter-group" style={{ maxWidth: 420, margin: "0 auto" }}>
          <SelectPicker
            value={quickDiningHall}
            onChange={(v) => setQuickDiningHall(v)}
            placeholder="All Dining Halls"
            options={[
              { value: "", label: "All Dining Halls" },
              ...diningHallOptions.map((h) => ({ value: h, label: h })),
            ]}
          />
        </div>
      </div>

      {loading ? (
        <div className="empty-state"><p>Loading listings...</p></div>
      ) : visibleListings.length === 0 ? (
        <div className="empty-state">
          {listings.length === 0 ? (
            <>
              <h3>No listings found</h3>
              <p>Check back later or create your own listing!</p>
            </>
          ) : (
            <>
              <h3>No matches</h3>
              <p>Try a different dining hall in the quick filter.</p>
            </>
          )}
        </div>
      ) : (
        <div className="listing-grid">
          {visibleListings.map((l) => (
            <ListingCard
              key={l.id}
              listing={l}
              currentUser={user}
              cardId={`listing-${l.id}`}
              onBuyNow={handleBuyNow}
              onNegotiate={handleNegotiate}
              onPlaceBid={handlePlaceBid}
              onViewBids={handleViewBids}
              onCancel={requestDeleteListing}
              onEdit={handleEditListing}
            />
          ))}
        </div>
      )}

      {modal?.type === "buyNow" && (
        <Modal title="Buy Now" onClose={() => setModal(null)} onConfirm={confirmBuyNow} confirmText={modal.processing ? "Processing..." : "Confirm"} confirmDisabled={modal.processing}>
          <p>You are about to purchase this swipe for <strong>${modal.listing.price} per swipe</strong>.</p>
          <div className="form-group">
            <label>Payment Method</label>
            <SelectPicker
              value={modal.payment}
              onChange={(v) => setModal((m) => ({ ...m, payment: v }))}
              options={[
                { value: "Venmo", label: "Venmo" },
                { value: "Zelle", label: "Zelle" },
                { value: "Cash", label: "Cash" },
              ]}
            />
          </div>
        </Modal>
      )}

      {modal?.type === "negotiate" && (
        <Modal
          title="Make an Offer"
          onClose={() => setModal(null)}
          onConfirm={confirmNegotiate}
          confirmText={modal.processing ? "Sending..." : "Confirm"}
          confirmDisabled={modal.processing || !modal.offer || Number(modal.offer) > Number(modal.listing?.price)}
        >
          <div className="form-group">
            <label>Your Offer ($)</label>
            <input
              type="text"
              inputMode="decimal"
              value={modal.offer}
              placeholder="0.00"
              onChange={(e) => setModal((m) => ({ ...m, offer: e.target.value }))}
              onBlur={() => setModal((m) => {
                const normalized = normalizeMoneyInput(m.offer);
                const max = Number(m.listing?.price);
                const n = Number(normalized);
                if (Number.isFinite(max) && Number.isFinite(n) && n > max) {
                  return { ...m, offer: max.toFixed(2) };
                }
                return { ...m, offer: normalized };
              })}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                setModal((m) => {
                  const normalized = normalizeMoneyInput(m.offer);
                  const max = Number(m.listing?.price);
                  const n = Number(normalized);
                  if (Number.isFinite(max) && Number.isFinite(n) && n > max) {
                    return { ...m, offer: max.toFixed(2) };
                  }
                  return { ...m, offer: normalized };
                });
                e.currentTarget.blur?.();
              }}
            />
            {Number(modal.offer) > Number(modal.listing?.price) && (
              <p style={{ color: "var(--danger)", marginTop: "0.5rem", fontSize: "0.9rem" }}>
                Offer cannot be higher than the listing price (${Number(modal.listing?.price).toFixed(2)}).
              </p>
            )}
          </div>
        </Modal>
      )}

      {modal?.type === "bid" && (
        <Modal title="Place a Bid" onClose={() => setModal(null)} onConfirm={confirmBid} confirmText={modal.processing ? "Placing bid..." : "Confirm"} confirmDisabled={modal.processing || !modal.amount}>
          <p>Current bid: <strong>${modal.listing.current_bid}</strong></p>
          <div className="form-group">
            <label>Your Bid ($)</label>
            <input
              type="text"
              inputMode="decimal"
              value={modal.amount}
              placeholder="0.00"
              onChange={(e) => setModal((m) => ({ ...m, amount: e.target.value }))}
              onBlur={() => setModal((m) => ({ ...m, amount: normalizeMoneyInput(m.amount) }))}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                setModal((m) => ({ ...m, amount: normalizeMoneyInput(m.amount) }));
                e.currentTarget.blur?.();
              }}
            />
          </div>
        </Modal>
      )}

      {modal?.type === "viewBids" && (
        <Modal
          title="Bids"
          onClose={() => setModal(null)}
          onConfirm={modal.listing ? () => handlePlaceBid(modal.listing) : undefined}
          confirmText="Place Bid"
          confirmClassName="btn btn-secondary"
        >
          <p>Current highest bid: <strong>${modal.currentBid}</strong></p>
          <hr style={{ margin: "1rem 0" }} />
          {modal.bids.length ? (
            modal.bids.map((b, i) => <p key={i}>{i + 1}. <strong>{b.bidder_name}</strong> — ${b.amount}</p>)
          ) : (
            <p>No bids yet.</p>
          )}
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

function ListingCard({ listing: l, currentUser, onBuyNow, onNegotiate, onPlaceBid, onViewBids, onCancel, onEdit, cardId }) {
  const isOwner = currentUser && currentUser.id === l.seller_id;
  const isAuction = l.type === "auction";
  const price = isAuction ? l.current_bid : l.price;

  return (
    <div className="listing-card" id={cardId}>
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
          <p>
            <IconSwipe className="listing-info-icon listing-info-icon--swipe" />
            {l.quantity} {l.quantity === 1 ? "swipe" : "swipes"}
          </p>
        )}
        {l.description && <p><IconNote className="listing-info-icon listing-info-icon--note" />{l.description}</p>}
        {isAuction && l.bid_count !== undefined && (
          <p><IconCoin className="listing-info-icon listing-info-icon--coin" />Current bid: ${l.current_bid} ({l.bid_count} bids)</p>
        )}
        {l.payment_methods && <p><IconCash className="listing-info-icon listing-info-icon--cash" />Payment: {l.payment_methods}</p>}
      </div>
      <div className="listing-lower">
        <div className="seller-rating">
          <span>Seller: {l.seller_name || "Unknown"}</span>
          {l.seller_rating ? (
            <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "0.25rem" }}>
              <span className="stars">{starsHtml(l.seller_rating)}</span>
              <span>({l.seller_rating.toFixed(1)})</span>
            </span>
          ) : (
            <span style={{ marginLeft: "auto", color: "var(--text-muted)", fontSize: "0.85rem" }}>No ratings yet</span>
          )}
        </div>
        <div className="listing-card-footer">
          {isOwner ? (
            <>
              <button
                className="btn btn-secondary"
                style={{ flex: 1 }}
                onClick={() => onEdit?.(l)}
              >
                Edit
              </button>
              <button className="btn btn-danger" style={{ flex: 1 }} onClick={() => onCancel(l.id)}>Delete</button>
            </>
          ) : isAuction ? (
            <>
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => onPlaceBid(l)}>Place Bid</button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => onViewBids(l)}>View Bids</button>
            </>
          ) : (
            <>
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => onBuyNow(l)}>Buy Now</button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => onNegotiate(l)}>Negotiate</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
