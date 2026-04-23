import { useState, useMemo, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import { api } from "../api";
import Modal from "../components/Modal";
import DatePicker from "../components/DatePicker";
import TimePicker from "../components/TimePicker";
import { IconCalendar, IconCash, IconClock, IconCoin, IconNote, IconPin } from "../components/InlineIcons";
import SelectPicker from "../components/SelectPicker";
import { normalizeMoneyInput } from "../utils/money";
import { DINING_HALL_OPTIONS, getDiningHallHours, getMealPeriodAvailability, getMealPeriodBounds, isDiningHallOpenOnDate } from "../utils/diningHallHours";
import { formatTimeRange12, formatDateMDY } from "../utils/time";
import { useNavigate } from "react-router-dom";

function starsHtml(rating) {
  return "⭐".repeat(Math.min(Math.round(rating || 0), 5));
}

export default function Search() {
  const { user } = useAuth();
  const showToast = useToast();
  const navigate = useNavigate();

  const [filters, setFilters] = useState({
    diningHall: "",
    listingType: "",
    date: "",
    maxPrice: "",
    minQuantity: "",
    mealPeriod: "",
    startTime: "",
    endTime: "",
    sortBy: "newest",
  });
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null);

  const mealAvailability = useMemo(
    () => getMealPeriodAvailability(filters.diningHall) || null,
    [filters.diningHall]
  );

  const diningHallOptionsForMealPeriod = useMemo(() => {
    if (!filters.mealPeriod) return DINING_HALL_OPTIONS;
    return DINING_HALL_OPTIONS.filter((o) => {
      const availability = getMealPeriodAvailability(o.value);
      return !!availability?.[filters.mealPeriod];
    });
  }, [filters.mealPeriod]);

  const mealPeriodOptions = useMemo(() => {
    const base = [
      { value: "breakfast", label: "Breakfast" },
      { value: "lunch", label: "Lunch" },
      { value: "dinner", label: "Dinner" },
      { value: "latenight", label: "Extended Dinner" },
    ];
    if (!filters.diningHall || !mealAvailability) return base;
    return base.filter((o) => !!mealAvailability[o.value]);
  }, [filters.diningHall, mealAvailability]);

  const updateFilter = (field) => (valOrEvent) => {
    const value = typeof valOrEvent === "string" ? valOrEvent : valOrEvent?.target?.value;
    setFilters((f) => ({ ...f, [field]: value }));
  };

  const formatPrice = (field) => (e) => {
    const val = e.target.value;
    setFilters((f) => ({ ...f, [field]: normalizeMoneyInput(val) }));
  };

  const onMoneyEnter = (field) => (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    setFilters((f) => ({ ...f, [field]: normalizeMoneyInput(f[field]) }));
    e.currentTarget.blur?.();
  };

  const searchListings = async (options = {}) => {
    if (!options.silent) setLoading(true);
    const params = new URLSearchParams();
    if (filters.diningHall) params.set("diningHall", filters.diningHall);
    if (filters.listingType) params.set("type", filters.listingType);
    if (filters.date) params.set("date", filters.date);
    if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
    if (filters.minQuantity) params.set("minQuantity", filters.minQuantity);
    if (filters.startTime) params.set("startTime", filters.startTime);
    if (filters.endTime) params.set("endTime", filters.endTime);
    if (filters.sortBy) params.set("sort", filters.sortBy);

    try {
      const data = await api(`/listings?${params.toString()}`);
      setResults(data.listings);
    } catch (err) {
      if (!options.silent) showToast(err.message, "error");
      setResults([]);
    } finally {
      if (!options.silent) setLoading(false);
    }
  };

  // Poll every 5 seconds when results are shown so auction bids stay up to date
  useEffect(() => {
    if (results === null) return;
    const interval = setInterval(() => searchListings({ silent: true }), 5000);
    return () => clearInterval(interval);
  }, [results !== null, filters]);

  const clearFilters = () => {
    setFilters({
      diningHall: "",
      listingType: "",
      date: "",
      maxPrice: "",
      minQuantity: "",
      mealPeriod: "",
      startTime: "",
      endTime: "",
      sortBy: "newest",
    });
    setResults(null);
  };

  // If a meal period is selected, ensure the selected dining hall (if any)
  // still supports that meal period.
  useMemo(() => {
    if (!filters.mealPeriod || !filters.diningHall) return null;
    const availability = getMealPeriodAvailability(filters.diningHall);
    if (!availability?.[filters.mealPeriod]) {
      setFilters((f) => ({ ...f, diningHall: "" }));
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.mealPeriod, filters.diningHall]);

  const applyMealPeriodToTimeRange = (nextDiningHall, nextMealPeriod) => {
    if (!nextMealPeriod) return { startTime: "", endTime: "" };

    const byHall = nextDiningHall ? getDiningHallHours(nextDiningHall, nextMealPeriod) : null;
    if (byHall) return { startTime: byHall[0], endTime: byHall[1] };

    const bounds = getMealPeriodBounds(nextMealPeriod);
    if (bounds) return { startTime: bounds[0], endTime: bounds[1] };
    return { startTime: "", endTime: "" };
  };

  const handleBuyNow = (listing) => {
    setModal({ type: "buyNow", listing, payment: "Venmo", processing: false });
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
      searchListings();
      if (data?.channelId) {
        window.dispatchEvent(new CustomEvent("messages-channels-updated"));
        navigate(`/messages/${data.channelId}`);
      }
    } catch (err) {
      showToast(err.message, "error");
      setModal((m) => ({ ...m, processing: false }));
    }
  };

  const handlePlaceBid = (listing) => {
    const currentBid = listing.current_bid || 0;
    setModal({ type: "bid", listing, amount: (currentBid + 0.5).toFixed(2), processing: false });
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
      searchListings();
    } catch (err) {
      showToast(err.message, "error");
      setModal((m) => ({ ...m, processing: false }));
    }
  };

  // Frontend safety net: hide results whose end time is already past
  // (based on Pacific/local time), so expired listings don't appear in
  // search results even if the backend row is still marked active.
  const now = new Date();
  const visibleResults = Array.isArray(results)
    ? results.filter((l) => {
        if (!l?.date || !l?.end_time) return true;
        const endDt = new Date(`${l.date}T${l.end_time}:00`);
        if (Number.isNaN(endDt.getTime())) return true;
        return endDt > now;
      })
    : results;

  return (
    <div className="container">
      <div className="page-header">
        <h1>Find Your Perfect Swipe</h1>
        <p>Search and filter meal swipe listings by your preferences</p>
      </div>

      <div className="search-section">
        <h3 style={{ marginBottom: "1rem", color: "var(--text-primary)" }}>Filters</h3>
        <div className="filters">
          <div className="filter-group">
            <label>Dining Hall</label>
            <SelectPicker
              value={filters.diningHall}
              onChange={(v) => {
                setFilters((f) => {
                  const value = v;
                  const times = f.mealPeriod ? applyMealPeriodToTimeRange(value, f.mealPeriod) : {};
                  return { ...f, diningHall: value, ...times };
                });
              }}
              placeholder="All Dining Halls"
              options={[
                ...diningHallOptionsForMealPeriod.map((o) => ({
                  ...o,
                  disabled: !!filters.date && !isDiningHallOpenOnDate(o.value, filters.date),
                })),
              ]}
            />
          </div>
          <div className="filter-group">
            <label>Meal Period</label>
            <SelectPicker
              value={filters.mealPeriod}
              onChange={(v) => {
                setFilters((f) => {
                  const value = v;
                  const times = applyMealPeriodToTimeRange(f.diningHall, value);
                  return { ...f, mealPeriod: value, ...times };
                });
              }}
              placeholder="Any meal period"
              options={mealPeriodOptions}
            />
          </div>
          <div className="filter-group">
            <label>Listing Type</label>
            <SelectPicker
              value={filters.listingType}
              onChange={updateFilter("listingType")}
              placeholder="All Types"
              options={[
                { value: "buy-now", label: "Buy Now" },
                { value: "auction", label: "Auction" },
              ]}
            />
          </div>
          <div className="filter-group">
            <label>Max price per swipe ($)</label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="15.00"
              value={filters.maxPrice}
              onChange={updateFilter("maxPrice")}
              onBlur={formatPrice("maxPrice")}
              onKeyDown={onMoneyEnter("maxPrice")}
            />
          </div>
          <div className="filter-group">
            <label>Min Swipes</label>
            <input
              type="number"
              min="1"
              step="1"
              placeholder="1"
              value={filters.minQuantity}
              onChange={updateFilter("minQuantity")}
            />
          </div>
          <div className="filter-group">
            <label>Date</label>
            <DatePicker
              value={filters.date}
              onChange={(v) => setFilters((f) => ({ ...f, date: v }))}
              placeholder="Any date"
              isDateDisabled={(iso) => !!filters.diningHall && !isDiningHallOpenOnDate(filters.diningHall, iso)}
            />
          </div>
          <div className="filter-group">
            <label>Sort By</label>
            <SelectPicker
              value={filters.sortBy}
              onChange={updateFilter("sortBy")}
              options={[
              { value: "newest", label: "Newest First" },
              { value: "price-low", label: "Price per swipe: Low to High" },
              { value: "price-high", label: "Price per swipe: High to Low" },
              { value: "rating", label: "Highest Rated Seller" },
              ]}
            />
          </div>
          <div className="filter-group">
            <label>Time From</label>
            <TimePicker
              value={filters.startTime}
              disabled={!(filters.diningHall && filters.mealPeriod)}
              minTime="07:00"
              maxTime={(() => {
                // If a specific dining hall + meal period are selected,
                // clamp the upper bound to that hall's closing time for
                // the chosen meal period so you can't search outside
                // when that meal actually exists.
                if (!filters.diningHall || !filters.mealPeriod) return undefined;
                const hours = getDiningHallHours(filters.diningHall, filters.mealPeriod);
                return hours?.[1];
              })()}
              onChange={(v) => setFilters((f) => ({ ...f, startTime: v }))}
              placeholder="Any time"
            />
          </div>
          <div className="filter-group">
            <label>Time Until</label>
            <TimePicker
              value={filters.endTime}
              disabled={!(filters.diningHall && filters.mealPeriod)}
              minTime={(() => {
                const base = "07:00";
                if (!filters.startTime) return base;
                // Ensure the \"until\" time is never before the \"from\" time.
                return filters.startTime;
              })()}
              maxTime={(() => {
                if (!filters.diningHall || !filters.mealPeriod) return undefined;
                const hours = getDiningHallHours(filters.diningHall, filters.mealPeriod);
                return hours?.[1];
              })()}
              onChange={(v) => setFilters((f) => ({ ...f, endTime: v }))}
              placeholder="Any time"
            />
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1.5rem" }}>
          <div style={{ display: "flex", gap: "1rem" }}>
            <button className="btn btn-primary" onClick={searchListings}>Apply Filters</button>
            <button className="btn btn-secondary" onClick={clearFilters}>Clear All</button>
          </div>
          <button
            type="button"
            onClick={clearFilters}
            style={{
              background: "none",
              border: "none",
              color: "var(--text-muted)",
              fontSize: "0.85rem",
              padding: "0.25rem 0",
              cursor: "pointer",
            }}
          >
            Reset filters
          </button>
        </div>
      </div>

      <div style={{ marginTop: "2rem" }}>
        <div className="section-header">
          <h2>{Array.isArray(visibleResults) ? `Search Results (${visibleResults.length} Listings Found)` : "Search Results"}</h2>
        </div>

        {loading ? (
          <div className="empty-state"><p>Searching...</p></div>
        ) : visibleResults === null ? (
          <div className="empty-state"><p>Use the filters above and click "Apply Filters" to search.</p></div>
        ) : visibleResults.length === 0 ? (
          <div className="empty-state">
            <h3>No listings match your filters</h3>
            <p>Try broadening your search criteria.</p>
          </div>
        ) : (
          <div className="listing-grid">
            {visibleResults.map((l) => {
              const isAuction = l.type === "auction";
              const price = isAuction ? l.current_bid : l.price;
              const isOwner = user && user.id === l.seller_id;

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
                    {l.description && <p><IconNote className="listing-info-icon listing-info-icon--note" />{l.description}</p>}
                    {isAuction && <p><IconCoin className="listing-info-icon listing-info-icon--coin" />Current bid: ${l.current_bid}</p>}
                    {l.payment_methods && <p><IconCash className="listing-info-icon listing-info-icon--cash" />Payment: {l.payment_methods}</p>}
                  </div>
                  <div className="seller-rating">
                    <span>Seller: {l.seller_name || "Unknown"}</span>
                    {l.seller_rating ? (
                      <>
                        <span className="stars">{starsHtml(l.seller_rating)}</span>
                        <span>({l.seller_rating.toFixed(1)})</span>
                      </>
                    ) : (
                      <span style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>No ratings yet</span>
                    )}
                  </div>
                  {isOwner ? (
                    <button className="btn btn-secondary btn-block" style={{ marginTop: "1rem" }} onClick={() => showToast("This is your listing", "info")}>
                      Your Listing
                    </button>
                  ) : isAuction ? (
                    <button className="btn btn-secondary btn-block" style={{ marginTop: "1rem" }} onClick={() => handlePlaceBid(l)}>
                      Place Bid
                    </button>
                  ) : (
                    <button className="btn btn-primary btn-block" style={{ marginTop: "1rem" }} onClick={() => handleBuyNow(l)}>
                      Buy Now — ${l.price}
                      <span className="listing-price-unit">/swipe</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modal?.type === "buyNow" && (
        <Modal title="Buy Now" onClose={() => setModal(null)} onConfirm={confirmBuyNow} confirmText={modal.processing ? "Processing..." : "Confirm"} confirmDisabled={modal.processing}>
          <p>Purchase this swipe for <strong>${modal.listing.price}</strong>?</p>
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
    </div>
  );
}
