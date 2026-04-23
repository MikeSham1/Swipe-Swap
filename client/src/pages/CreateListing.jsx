import { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useToast } from "../components/Toast";
import { api } from "../api";
import DatePicker from "../components/DatePicker";
import TimePicker from "../components/TimePicker";
import SelectPicker from "../components/SelectPicker";
import { normalizeMoneyInput } from "../utils/money";
import { DINING_HALL_OPTIONS, getDiningHallHours, getMealPeriodAvailability, isDiningHallOpenOnDate } from "../utils/diningHallHours";

export default function CreateListing() {
  const navigate = useNavigate();
  const showToast = useToast();
  const location = useLocation();
  const editingListing = location.state?.mode === "edit" ? location.state.listing : null;

  const baseMinTime = "07:00";

  const localTodayIso = (() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  })();

  const timeToMinutes = (t) => {
    const [h, m] = String(t || "").split(":").map(Number);
    if ([h, m].some((n) => Number.isNaN(n))) return null;
    return h * 60 + m;
  };

  const maxTime = (a, b) => {
    const am = timeToMinutes(a);
    const bm = timeToMinutes(b);
    if (am == null) return b;
    if (bm == null) return a;
    return am >= bm ? a : b;
  };

  const minTime = (a, b) => {
    const am = timeToMinutes(a);
    const bm = timeToMinutes(b);
    if (am == null) return b;
    if (bm == null) return a;
    return am <= bm ? a : b;
  };

  const nowMinTime = (() => {
    const d = new Date();
    let minutes = d.getHours() * 60 + d.getMinutes();
    minutes = Math.ceil(minutes / 5) * 5;
    const h = String(Math.floor(minutes / 60)).padStart(2, "0");
    const m = String(minutes % 60).padStart(2, "0");
    return `${h}:${m}`;
  })();

  const clampTimeForDate = (dateIso, time24) => {
    if (!time24) return time24;
    const minAllowed = dateIso === localTodayIso ? maxTime(nowMinTime, baseMinTime) : baseMinTime;
    const mins = timeToMinutes(time24);
    const minMins = timeToMinutes(minAllowed);
    if (mins == null || minMins == null) return time24;
    return mins < minMins ? minAllowed : time24;
  };

  const minAllowedTimeForDate = (dateIso) => (
    dateIso === localTodayIso ? maxTime(nowMinTime, baseMinTime) : baseMinTime
  );

  const [form, setForm] = useState({
    type: "buy-now",
    diningHall: "",
    date: "",
    mealPeriod: "",
    startTime: "",
    endTime: "",
    price: "",
    reservePrice: "",
    quantity: "1",
    description: "",
    venmo: false,
    zelle: false,
    cash: false,
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!editingListing) return;
    setForm((f) => {
      const payments = String(editingListing.payment_methods || "").split("/").map((s) => s.trim());
      return {
        ...f,
        type: editingListing.type || "buy-now",
        diningHall: editingListing.dining_hall || "",
        date: editingListing.date || "",
        mealPeriod: editingListing.meal_period || "",
        startTime: editingListing.start_time || "",
        endTime: editingListing.end_time || "",
        price: editingListing.type === "buy-now" && editingListing.price != null ? String(editingListing.price) : "",
        reservePrice: editingListing.type === "auction" && editingListing.reserve_price != null ? String(editingListing.reserve_price) : "",
        quantity: String(editingListing.quantity || "1"),
        description: editingListing.description || "",
        venmo: payments.includes("Venmo"),
        zelle: payments.includes("Zelle"),
        cash: payments.includes("Cash"),
      };
    });
    setSubmitted(false);
    setError("");
  }, [editingListing]);

  const mealAvailability = useMemo(
    () => getMealPeriodAvailability(form.diningHall) || null,
    [form.diningHall]
  );

  const diningHallOptionsForMealPeriod = useMemo(() => {
    if (!form.mealPeriod) return DINING_HALL_OPTIONS;
    return DINING_HALL_OPTIONS.filter((o) => {
      const availability = getMealPeriodAvailability(o.value);
      return !!availability?.[form.mealPeriod];
    });
  }, [form.mealPeriod]);

  const mealPeriodOptions = useMemo(() => {
    const base = [
      { value: "breakfast", label: "Breakfast" },
      { value: "lunch", label: "Lunch" },
      { value: "dinner", label: "Dinner" },
      { value: "latenight", label: "Extended Dinner" },
    ];
    if (!form.diningHall || !mealAvailability) return base;
    return base.filter((o) => !!mealAvailability[o.value]);
  }, [form.diningHall, mealAvailability]);

  const ensureMealPeriodConsistent = (state) => {
    if (!state.mealPeriod || !state.diningHall) return state;
    const hours = getDiningHallHours(state.diningHall, state.mealPeriod);
    if (!hours) {
      return { ...state, mealPeriod: "" };
    }
    const [openTime, closeTime] = hours;
    const openM = timeToMinutes(openTime);
    const closeM = timeToMinutes(closeTime);
    const startM = timeToMinutes(state.startTime);
    const endM = timeToMinutes(state.endTime);
    if (
      (startM != null && (startM < openM || startM > closeM)) ||
      (endM != null && (endM < openM || endM > closeM))
    ) {
      return { ...state, mealPeriod: "" };
    }
    return state;
  };

  const set = (field) => (e) => {
    const val = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [field]: val }));
    setError("");
  };

  const setWholeNumber = (field, { min = 1, max = 10 } = {}) => (e) => {
    const raw = String(e.target.value ?? "").trim();
    if (raw === "") {
      setForm((f) => ({ ...f, [field]: "" }));
      setError("");
      return;
    }

    // Allow users to type decimals, but coerce down to a whole number.
    // Examples: "1.3" -> 1, "2.6" -> 2 (never "13" or "26").
    const cleaned = raw.replace(/[^\d.]/g, "");
    let n = Number.parseFloat(cleaned);
    if (!Number.isFinite(n)) n = min;
    n = Math.floor(n);
    if (n < min) n = min;
    if (n > max) n = max;
    setForm((f) => ({ ...f, [field]: String(n) }));
    setError("");
  };

  const formatPrice = (field) => () => {
    setForm((f) => ({ ...f, [field]: normalizeMoneyInput(f[field]) }));
  };

  const onMoneyEnter = (field) => (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    setForm((f) => ({ ...f, [field]: normalizeMoneyInput(f[field]) }));
    e.currentTarget.blur?.();
  };

  useEffect(() => {
    if (!form.diningHall || !form.mealPeriod) return;
    const hours = getDiningHallHours(form.diningHall, form.mealPeriod);
    if (!hours) {
      setForm((f) => (f.mealPeriod ? { ...f, mealPeriod: "" } : f));
      setError("That dining hall is closed for the selected meal period");
      return;
    }
    const [openTime, closeTime] = hours;

    setForm((f) => {
      // When a hall + meal period are selected, always align to that window.
      // (Date may still invalidate "in the past", but the hour range is fixed.)
      return { ...f, startTime: openTime, endTime: closeTime };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.diningHall, form.mealPeriod]);

  useEffect(() => {
    if (!form.mealPeriod || !form.diningHall) return;
    const availability = getMealPeriodAvailability(form.diningHall);
    if (!availability?.[form.mealPeriod]) {
      setForm((f) => ({ ...f, diningHall: "" }));
    }
  }, [form.mealPeriod, form.diningHall]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(true);

    let startTimeToSend = form.startTime;
    let endTimeToSend = form.endTime;
    if (form.mealPeriod) {
      // Hard clamp to the dining hall + meal period window so we never send
      // a start/end time outside the allowed range to the backend.
      const hours = getDiningHallHours(form.diningHall, form.mealPeriod);
      if (!hours) {
        setError("That dining hall is closed for the selected meal period");
        return;
      }
      const [openTime, closeTime] = hours;
      startTimeToSend = openTime;
      endTimeToSend = closeTime;
      if (form.startTime !== openTime || form.endTime !== closeTime) {
        setForm((f) => ({ ...f, startTime: openTime, endTime: closeTime }));
      }
    }
    // When "Until" is 12:00 AM (00:00), treat as 11:59 PM (23:59) so it passes dining hall hours validation
    if (endTimeToSend === "00:00") endTimeToSend = "23:59";

    const hasPayment = !!(form.venmo || form.zelle || form.cash);
    if (!e.currentTarget.checkValidity()) {
      if (!hasPayment) setError("Please select at least one payment method");
      return;
    }
    setError("");
    setLoading(true);

    const payments = [];
    if (form.venmo) payments.push("Venmo");
    if (form.zelle) payments.push("Zelle");
    if (form.cash) payments.push("Cash");
    if (!payments.length) {
      setLoading(false);
      setError("Please select at least one payment method");
      return;
    }

    const body = {
      type: form.type,
      diningHall: form.diningHall,
      date: form.date,
      mealPeriod: form.mealPeriod || undefined,
      startTime: startTimeToSend,
      endTime: endTimeToSend,
      quantity: Number(form.quantity),
      description: form.description || undefined,
      paymentMethods: payments.join("/") || undefined,
    };

    if (form.type === "buy-now") {
      body.price = parseFloat(form.price);
    } else if (form.reservePrice) {
      body.reservePrice = parseFloat(form.reservePrice);
    }

    try {
      if (editingListing) {
        await api(`/listings/${editingListing.id}`, {
          method: "PUT",
          body: JSON.stringify({
            diningHall: body.diningHall,
            date: body.date,
            mealPeriod: body.mealPeriod,
            startTime: body.startTime,
            endTime: body.endTime,
            price: body.price,
            description: body.description,
            paymentMethods: body.paymentMethods,
          }),
        });
        showToast("Listing updated successfully!");
      } else {
        await api("/listings", { method: "POST", body: JSON.stringify(body) });
        showToast("Listing created successfully!");
      }
      setTimeout(() => navigate("/listings"), 1000);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: "800px" }}>
      <div className="page-header">
        <h1>{editingListing ? "Edit Listing" : "Create a New Listing"}</h1>
        <p>List your available meal swipes for other students to purchase</p>
      </div>

      <form onSubmit={handleSubmit} className={submitted ? "was-submitted" : ""}>
        <div className="form-group">
          <label>Listing Type *</label>
          <div
            className="type-slider"
            onClick={() => setForm((f) => ({ ...f, type: f.type === "buy-now" ? "auction" : "buy-now" }))}
          >
            <div className={`type-slider-track ${form.type === "auction" ? "auction" : ""}`}>
              <div className="type-slider-thumb" />
            </div>
            <span className={`type-slider-label ${form.type === "buy-now" ? "active" : ""}`}>
              <svg
                className="type-slider-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
              >
                <rect
                  x="1"
                  y="4"
                  width="22"
                  height="16"
                  rx="2"
                  stroke="var(--money-stroke)"
                  strokeWidth="1.5"
                  fill="var(--money-fill)"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="3.5"
                  stroke="var(--money-stroke)"
                  strokeWidth="1.5"
                  fill="var(--money-fill-soft)"
                />
                <path
                  d="M12 9.5v-1m0 7v1m-2.5-4.5h-.5m6 0h-.5"
                  stroke="var(--money-stroke)"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </svg>{" "}
              Sell Now
            </span>
            <span className={`type-slider-label ${form.type === "auction" ? "active" : ""}`}>
              <img
                src={form.type === "auction" ? "/auction-bids-black.png" : "/auction-bids.png"}
                alt="Auction"
                className="type-slider-img"
              />{" "}
              Auction
            </span>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="diningHall">Dining Hall *</label>
          <SelectPicker
            value={form.diningHall}
            onChange={(v) => {
              setForm((f) => ({ ...f, diningHall: v }));
              setError("");
            }}
            required
            invalid={submitted && !form.diningHall}
            placeholder="Select a dining hall"
            options={diningHallOptionsForMealPeriod.map((o) => ({
              ...o,
              disabled: !!form.date && !isDiningHallOpenOnDate(o.value, form.date),
            }))}
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <div className="form-group">
            <label>Date *</label>
            <DatePicker
              value={form.date}
              minDate={localTodayIso}
              isDateDisabled={(iso) => !!form.diningHall && !isDiningHallOpenOnDate(form.diningHall, iso)}
              onChange={(v) => {
                const nextDate = v < localTodayIso ? localTodayIso : v;
                setForm((f) => {
                  const hours = f.mealPeriod ? getDiningHallHours(f.diningHall, f.mealPeriod) : null;
                  const minAllowed = minAllowedTimeForDate(nextDate);
                  const openTime = hours?.[0];
                  const closeTime = hours?.[1];

                  const minStart = maxTime(minAllowed, openTime || baseMinTime);
                  const maxEnd = closeTime || undefined;

                  let nextStart = clampTimeForDate(nextDate, f.startTime);
                  let nextEnd = clampTimeForDate(nextDate, f.endTime);
                  if (maxEnd) {
                    if (nextStart) nextStart = minTime(nextStart, maxEnd);
                    if (nextEnd) nextEnd = minTime(nextEnd, maxEnd);
                  }
                  if (nextStart) nextStart = maxTime(nextStart, minStart);
                  if (nextEnd) nextEnd = maxTime(nextEnd, minStart);

                  return { ...f, date: nextDate, startTime: nextStart, endTime: nextEnd };
                });
                setError("");
              }}
              required
              invalid={submitted && !form.date}
            />
          </div>
          <div className="form-group">
            <label htmlFor="mealPeriod">Meal Period</label>
            <SelectPicker
              value={form.mealPeriod}
              onChange={(v) => {
                setForm((f) => ({ ...f, mealPeriod: v }));
                setError("");
              }}
              placeholder="Select meal period"
              options={mealPeriodOptions}
            />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <div className="form-group">
            <label>Available From *</label>
            <TimePicker
              value={form.startTime}
              disabled={!(form.diningHall && form.mealPeriod)}
              minTime={(() => {
                const hours = form.mealPeriod && form.diningHall ? getDiningHallHours(form.diningHall, form.mealPeriod) : null;
                const openTime = hours?.[0];
                return openTime || baseMinTime;
              })()}
              maxTime={(() => {
                const hours = form.mealPeriod && form.diningHall ? getDiningHallHours(form.diningHall, form.mealPeriod) : null;
                return hours?.[1];
              })()}
              onChange={(v) => {
                const next = clampTimeForDate(form.date, v);
                setForm((f) => {
                  const base = ensureMealPeriodConsistent({ ...f, startTime: next });

                  // If the existing endTime is now earlier than the new startTime,
                  // bump endTime up to match the new startTime so we never have
                  // an \"Available Until\" before \"Available From\".
                  if (base.endTime) {
                    const startM = timeToMinutes(next);
                    const endM = timeToMinutes(base.endTime);
                    if (startM != null && endM != null && endM < startM) {
                      return { ...base, endTime: next };
                    }
                  }

                  return base;
                });
                setError("");
              }}
              placeholder="Select start time"
              required={!!(form.diningHall && form.mealPeriod)}
              invalid={submitted && !!(form.diningHall && form.mealPeriod) && !form.startTime}
            />
          </div>
          <div className="form-group">
            <label>Available Until *</label>
            <TimePicker
              value={form.endTime}
              disabled={!(form.diningHall && form.mealPeriod)}
              minTime={(() => {
                const hours = form.mealPeriod && form.diningHall ? getDiningHallHours(form.diningHall, form.mealPeriod) : null;
                const openTime = hours?.[0];
                const minBase = openTime || baseMinTime;
                return form.startTime ? maxTime(minBase, form.startTime) : minBase;
              })()}
              maxTime={(() => {
                const hours = form.mealPeriod && form.diningHall ? getDiningHallHours(form.diningHall, form.mealPeriod) : null;
                return hours?.[1];
              })()}
              onChange={(v) => {
                // When user selects 12:00 AM (00:00) for "until", treat as 11:59 PM (23:59) - end of night
                const normalized = v === "00:00" ? "23:59" : v;
                const next = clampTimeForDate(form.date, normalized);
                setForm((f) => ensureMealPeriodConsistent({ ...f, endTime: next }));
                setError("");
              }}
              placeholder="Select end time"
              required={!!(form.diningHall && form.mealPeriod)}
              invalid={submitted && !!(form.diningHall && form.mealPeriod) && !form.endTime}
            />
          </div>
        </div>

        {form.type === "buy-now" ? (
          <>
            <div className="form-group">
            <label htmlFor="quantity">Number of Swipes *</label>
              <input
                type="number"
                id="quantity"
                min="1"
                max="10"
                step="1"
                inputMode="numeric"
                required
                value={form.quantity}
                onChange={setWholeNumber("quantity")}
              />
            </div>
            <div className="form-group">
              <label htmlFor="price">Price Per Swipe ($) *</label>
              <input
                type="text"
                inputMode="decimal"
                id="price"
                placeholder="8.00"
                required
                value={form.price}
                onChange={set("price")}
                onBlur={formatPrice("price")}
                onKeyDown={onMoneyEnter("price")}
              />
              <small style={{ color: "var(--text-muted)", display: "block", marginTop: "0.3rem" }}>
                Typical prices per swipe range from $5–$12
              </small>
            </div>
          </>
        ) : (
          <>
            <div className="form-group">
              <label htmlFor="quantity">Number of Swipes *</label>
              <input
                type="number"
                id="quantity"
                min="1"
                max="10"
                step="1"
                inputMode="numeric"
                required
                value={form.quantity}
                onChange={setWholeNumber("quantity")}
              />
            </div>
            <div className="form-group">
              <label htmlFor="reservePrice">Reserve Price Per Swipe (Optional)</label>
              <input
                type="text"
                inputMode="decimal"
                id="reservePrice"
                placeholder="8.00"
                value={form.reservePrice}
                onChange={set("reservePrice")}
                onBlur={formatPrice("reservePrice")}
                onKeyDown={onMoneyEnter("reservePrice")}
              />
              <small style={{ color: "var(--text-muted)", display: "block", marginTop: "0.25rem" }}>
                Reserve price per swipe is the minimum you’re willing to accept. Hidden from buyers.
              </small>
            </div>
          </>
        )}

        <div className="form-group">
          <label htmlFor="description">Description (Optional)</label>
          <textarea id="description" placeholder="Add details about the swipe, meetup preferences, etc." value={form.description} onChange={set("description")} />
        </div>

        <div className="form-group">
          <label>Accepted Payment Methods</label>
          <div id="paymentMethods" className={`payment-chips ${submitted && !form.venmo && !form.zelle && !form.cash ? "payment-chips--invalid" : ""}`}>
            <input
              type="text"
              required
              value={form.venmo || form.zelle || form.cash ? "1" : ""}
              readOnly
              tabIndex={-1}
              data-scroll-target="paymentMethods"
              style={{ position: "absolute", opacity: 0, height: 0, width: 0, pointerEvents: "none" }}
            />
            <button
              type="button"
              className={`payment-chip ${form.venmo ? "active" : ""}`}
              onClick={() => {
                setForm((f) => ({ ...f, venmo: !f.venmo }));
                setError("");
              }}
            >
              <svg className="payment-chip-logo" viewBox="0 0 24 24" width="20" height="20" fill="none">
                <path d="M19.5 2.25C20.1 3.3 20.4 4.35 20.4 5.7c0 4.5-3.84 10.35-6.96 14.55H6.84L4.5 3.45l5.7-.54 1.32 10.65c1.86-3.06 4.14-7.89 4.14-11.16 0-1.26-.21-2.16-.54-2.85L19.5 2.25z" fill={form.venmo ? "#3D95CE" : "#6b7fa0"}/>
              </svg>
              Venmo
            </button>
            <button
              type="button"
              className={`payment-chip ${form.zelle ? "active" : ""}`}
              onClick={() => {
                setForm((f) => ({ ...f, zelle: !f.zelle }));
                setError("");
              }}
            >
              <svg className="payment-chip-logo" viewBox="0 0 24 24" width="20" height="20" fill="none">
                <path d="M13.5 2L6 13.5h5.25L9.75 22 18 10.5h-5.25L13.5 2z" fill={form.zelle ? "#6C1CD3" : "#6b7fa0"}/>
              </svg>
              Zelle
            </button>
            <button
              type="button"
              className={`payment-chip ${form.cash ? "active" : ""}`}
              onClick={() => {
                setForm((f) => ({ ...f, cash: !f.cash }));
                setError("");
              }}
            >
              <svg className="payment-chip-logo" viewBox="0 0 24 24" width="20" height="20" fill="none">
                <rect x="1" y="4" width="22" height="16" rx="2" stroke={form.cash ? "var(--money-stroke)" : "#6b7fa0"} strokeWidth="1.5" fill={form.cash ? "var(--money-fill-soft)" : "none"}/>
                <circle cx="12" cy="12" r="3.5" stroke={form.cash ? "var(--money-stroke)" : "#6b7fa0"} strokeWidth="1.5" fill={form.cash ? "var(--money-fill)" : "none"}/>
                <path d="M12 9.5v-1m0 7v1m-2.5-4.5h-.5m6 0h-.5" stroke={form.cash ? "var(--money-stroke)" : "#6b7fa0"} strokeWidth="1.2" strokeLinecap="round"/>
              </svg>
              Cash
            </button>
          </div>
        </div>

        {error && <p className="error-msg" style={{ display: "block", marginBottom: "1rem" }}>{error}</p>}

        <div style={{ display: "flex", gap: "1rem", marginTop: "2rem" }}>
          <button type="submit" className="btn btn-secondary" style={{ flex: 1 }} disabled={loading}>
            {loading ? (editingListing ? "Saving..." : "Creating...") : editingListing ? "Save Changes" : "Create Listing"}
          </button>
          <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={() => navigate("/listings")}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
