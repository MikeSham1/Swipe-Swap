import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useToast } from "../components/Toast";
import { api } from "../api";
import Modal from "../components/Modal";
import { IconCalendar, IconClock, IconPin, IconSwipe } from "../components/InlineIcons";
import { formatTimeRange12, formatDateMDY } from "../utils/time";

export default function AccountListings() {
  const navigate = useNavigate();
  const showToast = useToast();

  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);

  const load = async (options = {}) => {
    if (!options.silent) setLoading(true);
    try {
      const data = await api("/listings/user/mine");
      setListings(data.listings || []);
    } catch (err) {
      if (!options.silent) showToast(err.message, "error");
      setListings([]);
    } finally {
      if (!options.silent) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll every 5 seconds so listings and auction status stay up to date
  useEffect(() => {
    const interval = setInterval(() => load({ silent: true }), 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeListings = useMemo(
    () => listings.filter((l) => l.status === "active"),
    [listings]
  );
  const visible = activeListings;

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
      load();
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
      load();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleAcceptOffer = async (txnId) => {
    if (!txnId) return;
    if (!window.confirm("Accept this offer and mark the listing as sold?")) return;
    try {
      const data = await api(`/transactions/${txnId}/accept`, { method: "POST" });
      showToast(data.message);
      load();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="container">
      <div className="page-header">
        <h1>My Listings</h1>
        <p>View and manage your current listings</p>
      </div>

      <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap", marginBottom: "1.25rem" }}>
        <button
          className="btn btn-primary"
          type="button"
          disabled
        >
          Current ({activeListings.length})
        </button>
        <Link to="/account" className="btn btn-secondary">
          Back
        </Link>
      </div>

      {loading ? (
        <div className="empty-state"><p>Loading...</p></div>
      ) : visible.length === 0 ? (
        <div className="empty-state">
          <h3>No current listings</h3>
          <p>Create a listing to start selling swipes.</p>
        </div>
      ) : (
        <div className="listing-grid">
          {visible.map((l) => {
            const isAuction = l.type === "auction";
            const price = isAuction ? l.current_bid : l.price;
            const statusBadge = l.status === "active"
              ? <span className="badge badge-success">Active</span>
              : l.status === "sold"
                ? <span className="badge badge-warning">Sold</span>
                : <span className="badge">{l.status}</span>;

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
                  {l.pending_offer_amount != null && l.pending_offer_transaction_id && (
                    <p style={{ marginTop: "0.5rem" }}>
                      <strong>Offer:</strong> ${Number(l.pending_offer_amount).toFixed(2)}{" "}
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: "0.35rem 0.6rem", fontSize: "0.85rem", marginLeft: "0.5rem" }}
                        onClick={() => handleAcceptOffer(l.pending_offer_transaction_id)}
                      >
                        Accept offer
                      </button>
                    </p>
                  )}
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

      <div style={{ textAlign: "center", marginTop: "1.5rem" }}>
        <button className="btn btn-secondary" onClick={() => navigate("/create-listing")}>
          Create New Listing
        </button>
      </div>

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

