import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import Modal from "../components/Modal";
import { api } from "../api";
import { formatDateMDY } from "../utils/time";

export default function AccountTransactions() {
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const showToast = useToast();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);

  const load = async (options = {}) => {
    if (!options.silent) setLoading(true);
    try {
      const data = await api("/transactions/mine");
      setTransactions(data.transactions || []);
    } catch (err) {
      if (!options.silent) showToast(err.message, "error");
      setTransactions([]);
    } finally {
      if (!options.silent) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll every 5 seconds so transaction status stays up to date
  useEffect(() => {
    const interval = setInterval(() => load({ silent: true }), 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pastTransactions = (transactions || []).filter((t) => t.status !== "pending");

  const handleRate = async (txnId) => {
    try {
      const check = await api(`/ratings/can-rate/${txnId}`);
      if (!check.canRate) {
        showToast(check.reason || "Cannot rate this transaction", "info");
        if (check.reason === "Already rated") {
          setTransactions((prev) =>
            (prev || []).map((t) =>
              t.id === txnId ? { ...t, has_rated_by_me: 1 } : t
            )
          );
        }
        return;
      }
    } catch {
      // If the pre-check fails, still allow user to attempt rating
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
          t.id === modal.txnId ? { ...t, has_rated_by_me: 1 } : t
        )
      );
    } catch (err) {
      showToast(err.message, "error");
      setModal((m) => ({ ...m, processing: false }));
    }
  };

  return (
    <div className="container">
      <div className="page-header">
        <h1>Past Transactions</h1>
        <p>Your complete transaction history</p>
      </div>

      <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap", marginBottom: "1.25rem" }}>
        <Link to="/account" className="btn btn-secondary">
          Back
        </Link>
      </div>

      {loading ? (
        <div className="empty-state"><p>Loading...</p></div>
      ) : pastTransactions.length === 0 ? (
        <div className="empty-state">
          <h3>No transactions yet</h3>
          <p>Buy or sell a swipe to see your transaction history here.</p>
        </div>
      ) : (
        <div className="transaction-list">
          {pastTransactions.map((t) => {
            const isBuyer = currentUser && t.buyer_id === currentUser.id;
            const label = isBuyer ? `Bought Swipe at ${t.dining_hall}` : `Sold Swipe at ${t.dining_hall}`;

            return (
              <div
                className="transaction-item"
                key={t.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/listings/${t.listing_id}`, { state: { from: "account-transactions" } })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate(`/listings/${t.listing_id}`, { state: { from: "account-transactions" } });
                  }
                }}
              >
                <div className="transaction-details">
                  <strong>{label}</strong>
                  <div className="transaction-date">
                    {formatDateMDY(t.date)} &middot; {t.status} &middot; {isBuyer ? `with ${t.seller_name}` : `with ${t.buyer_name}`}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                  <div
                    className="transaction-amount"
                    style={isBuyer ? { color: "var(--danger)" } : { color: "var(--money-stroke)" }}
                  >
                    {isBuyer ? "-" : "+"}${Number(t.amount).toFixed(2)}
                  </div>
                  {t.channel_id && (
                    <Link
                      to={`/messages/${t.channel_id}`}
                      className="btn btn-secondary"
                      style={{ padding: "0.4rem 0.7rem", fontSize: "0.9rem" }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      Open Messages
                    </Link>
                  )}
                  {t.status === "completed" && !t.has_rated_by_me && (
                    <button
                      className="btn btn-secondary"
                      style={{ padding: "0.4rem 0.7rem", fontSize: "0.9rem" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRate(t.id);
                      }}
                    >
                      Rate
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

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
    </div>
  );
}

