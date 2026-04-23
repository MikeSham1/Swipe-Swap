import { useEffect, useState } from "react";
import { useParams, Link, useNavigate, useLocation } from "react-router-dom";
import { api } from "../api";
import { useToast } from "../components/Toast";
import { useAuth } from "../context/AuthContext";
import { formatDateMDY, formatTimeRange12 } from "../utils/time";

export default function ListingDetails() {
  const { id } = useParams();
  const { user: currentUser } = useAuth();
  const showToast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const data = await api(`/listings/${id}`);
        if (!active) return;
        setListing(data.listing || null);
      } catch (err) {
        if (!active) return;
        setError(err.message || "Failed to load listing");
        setListing(null);
      } finally {
        if (!active) return;
        setLoading(false);
      }
    }

    if (id) {
      load();
    }

    return () => {
      active = false;
    };
  }, [id]);

  const fromAccountTransactions = location.state?.from === "account-transactions";

  const handleBack = () => {
    if (fromAccountTransactions) {
      navigate("/account/transactions");
    } else {
      navigate(-1);
    }
  };

  const isOwner = currentUser && listing && currentUser.id === listing.seller_id;
  const isAuction = listing && listing.type === "auction";
  const price = listing ? (isAuction ? listing.current_bid : listing.price) : null;

  return (
    <div className="container">
      <div className="page-header">
        <h1>Listing Details</h1>
        <p>Full details for this swipe listing</p>
      </div>

      <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap", marginBottom: "1.25rem" }}>
        <button type="button" className="btn btn-secondary" onClick={handleBack}>
          Back
        </button>
        <Link to="/listings" className="btn btn-primary">
          Browse Listings
        </Link>
      </div>

      {loading && (
        <div className="empty-state">
          <p>Loading listing...</p>
        </div>
      )}

      {!loading && error && (
        <div className="empty-state">
          <h3>Unable to load listing</h3>
          <p style={{ color: "var(--danger)" }}>{error}</p>
        </div>
      )}

      {!loading && !error && !listing && (
        <div className="empty-state">
          <h3>Listing not found</h3>
          <p>This listing may have been deleted or is no longer available.</p>
        </div>
      )}

      {!loading && !error && listing && (
        <div className="listing-details-card">
          <div className="listing-header">
            <span className={`listing-type ${isAuction ? "auction" : "buy-now"}`}>
              {isAuction ? "Auction" : "Buy Now"}
            </span>
            {price != null && (
              <span className="listing-price">
                ${price}
                <span className="listing-price-unit">/swipe</span>
              </span>
            )}
          </div>

          <div className="listing-info">
            <p>
              <strong>Dining hall:</strong> {listing.dining_hall}
            </p>
            <p>
              <strong>Date:</strong> {formatDateMDY(listing.date)}
            </p>
            <p>
              <strong>Time window:</strong> {formatTimeRange12(listing.start_time, listing.end_time)}
            </p>
            {typeof listing.quantity === "number" && (
              <p>
                <strong>Swipes:</strong> {listing.quantity} {listing.quantity === 1 ? "swipe" : "swipes"}
              </p>
            )}
            {listing.payment_methods && (
              <p>
                <strong>Payment methods:</strong> {listing.payment_methods}
              </p>
            )}
            {listing.description && (
              <p>
                <strong>Notes:</strong> {listing.description}
              </p>
            )}
          </div>

          <div className="listing-lower">
            <div className="seller-rating">
              <span>Seller: {listing.seller_name || "Unknown"}</span>
              {listing.seller_rating ? (
                <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "0.25rem" }}>
                  <span className="stars">{"⭐".repeat(Math.min(Math.round(listing.seller_rating || 0), 5))}</span>
                  <span>({listing.seller_rating.toFixed(1)})</span>
                </span>
              ) : (
                <span style={{ marginLeft: "auto", color: "var(--text-muted)", fontSize: "0.85rem" }}>No ratings yet</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

