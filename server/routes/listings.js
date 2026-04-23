const express = require("express");
const { v4: uuidv4 } = require("uuid");
const db = require("../db");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const { getDiningHallHours, normalizeDiningHallName, isDiningHallOpenOnDate } = require("../utils/diningHallHours");
const { expireStaleListings } = require("../utils/listingExpiry");
const { closeMessageChannelsForListingId, closeMessageChannelsForTransactionIds } = require("../utils/closeMessageChannels");

const router = express.Router();

// Browse listings with filters (date/time range, dining hall, type, price)
router.get("/", optionalAuth, (req, res) => {
  expireStaleListings(db);
  const { diningHall, date, startTime, endTime, type, minPrice, maxPrice, minQuantity, sort, page = 1, limit = 20 } = req.query;

  let sql = `
    SELECT l.*, u.first_name || ' ' || substr(u.last_name, 1, 1) AS seller_name, u.rating AS seller_rating
    FROM listings l
    JOIN users u ON l.seller_id = u.id
    WHERE l.status = 'active'
      AND NOT (
        (l.expires_at IS NOT NULL AND datetime(l.expires_at, 'localtime') <= datetime('now', 'localtime'))
        OR datetime(l.date || ' ' || l.end_time) <= datetime('now', 'localtime')
      )
  `;
  const params = [];

  if (diningHall) {
    sql += " AND l.dining_hall = ?";
    params.push(diningHall);
  }
  if (date) {
    sql += " AND l.date = ?";
    params.push(date);
  }
  // Time filtering: treat as interval overlap with [startTime, endTime].
  // If only startTime is provided, keep listings whose end_time is AFTER that time.
  // If only endTime is provided, keep listings whose start_time is BEFORE that time.
  if (startTime && endTime) {
    sql += " AND l.end_time >= ? AND l.start_time <= ?";
    params.push(startTime, endTime);
  } else if (startTime) {
    sql += " AND l.end_time >= ?";
    params.push(startTime);
  } else if (endTime) {
    sql += " AND l.start_time <= ?";
    params.push(endTime);
  }
  if (type) {
    sql += " AND l.type = ?";
    params.push(type);
  }
  if (minQuantity) {
    sql += " AND l.quantity >= ?";
    params.push(parseInt(minQuantity, 10));
  }
  if (minPrice) {
    sql += " AND COALESCE(l.price, l.current_bid) >= ?";
    params.push(parseFloat(minPrice));
  }
  if (maxPrice) {
    sql += " AND COALESCE(l.price, l.current_bid) <= ?";
    params.push(parseFloat(maxPrice));
  }

  if (sort === "price-low") sql += " ORDER BY COALESCE(l.price, l.current_bid) ASC";
  else if (sort === "price-high") sql += " ORDER BY COALESCE(l.price, l.current_bid) DESC";
  else if (sort === "rating") sql += " ORDER BY u.rating DESC";
  else if (sort === "newest") sql += " ORDER BY l.created_at DESC";
  else sql += " ORDER BY l.created_at DESC";

  const offset = (parseInt(page) - 1) * parseInt(limit);
  sql += " LIMIT ? OFFSET ?";
  params.push(parseInt(limit), offset);

  const listings = db.prepare(sql).all(...params);

  // Final safety net: filter out any listings that are already expired based
  // on their meal end time or explicit expires_at, using server-side JS dates
  // in local Pacific time.
  const now = new Date();
  const visibleListings = listings.filter((l) => {
    let expired = false;

    if (l.expires_at) {
      const exp = new Date(l.expires_at);
      if (!Number.isNaN(exp.getTime()) && exp <= now) {
        expired = true;
      }
    }

    if (!expired && l.date && l.end_time) {
      const endDt = new Date(`${l.date}T${l.end_time}:00`);
      if (!Number.isNaN(endDt.getTime()) && endDt <= now) {
        expired = true;
      }
    }

    return !expired;
  });

  const total = visibleListings.length;

  res.json({ listings: visibleListings, total, page: parseInt(page), limit: parseInt(limit) });
});

// Get listings by current user (my listings)
// IMPORTANT: This must come before "/:id" routes.
router.get("/user/mine", requireAuth, (req, res) => {
  expireStaleListings(db);
  const listings = db.prepare(`
    SELECT
      l.*,
      (
        SELECT t.amount
        FROM transactions t
        WHERE t.listing_id = l.id
          AND t.type = 'negotiated'
          AND t.status = 'pending'
        ORDER BY t.created_at DESC
        LIMIT 1
      ) AS pending_offer_amount,
      (
        SELECT t.id
        FROM transactions t
        WHERE t.listing_id = l.id
          AND t.type = 'negotiated'
          AND t.status = 'pending'
        ORDER BY t.created_at DESC
        LIMIT 1
      ) AS pending_offer_transaction_id
    FROM listings l
    WHERE l.seller_id = ?
    ORDER BY l.created_at DESC
  `).all(req.user.id);

  res.json({ listings });
});

// Get single listing by ID
router.get("/:id", optionalAuth, (req, res) => {
  expireStaleListings(db);
  const listing = db.prepare(`
    SELECT l.*, u.first_name || ' ' || substr(u.last_name, 1, 1) AS seller_name,
           u.rating AS seller_rating, u.total_transactions AS seller_transactions
    FROM listings l
    JOIN users u ON l.seller_id = u.id
    WHERE l.id = ?
  `).get(req.params.id);

  if (!listing) {
    return res.status(404).json({ error: "Listing not found" });
  }

  if (listing.type === "auction") {
    const bidCount = db.prepare("SELECT COUNT(*) as count FROM bids WHERE listing_id = ?").get(listing.id).count;
    listing.bid_count = bidCount;
  }

  res.json({ listing });
});

// Create a new listing (buy-now or auction)
router.post("/", requireAuth, (req, res) => {
  const {
    type, diningHall, date, mealPeriod, startTime, endTime: endTimeRaw,
    price, reservePrice, quantity,
    description, paymentMethods, expiresAt
  } = req.body;

  if (!type || !diningHall || !date || !startTime || !endTimeRaw) {
    return res.status(400).json({ error: "Type, dining hall, date, start time, and end time are required" });
  }

  // Treat 12:00 AM (00:00) as 11:59 PM (23:59) so "end of night" passes dining hall hours (e.g. Extended Dinner 10 PM–11:59 PM)
  const endTime = endTimeRaw === "00:00" ? "23:59" : endTimeRaw;

  const canonicalDiningHall = normalizeDiningHallName(diningHall);
  if (!canonicalDiningHall || canonicalDiningHall === "Bruin Bowl" || canonicalDiningHall === "Food Trucks" || canonicalDiningHall === "Sack Lunch Program") {
    return res.status(400).json({ error: "That dining hall is not valid" });
  }
  if (!isDiningHallOpenOnDate(canonicalDiningHall, date)) {
    return res.status(400).json({ error: "That dining hall is closed on the selected date" });
  }

  if (type === "buy-now" && !price) {
    return res.status(400).json({ error: "Price is required for buy-now listings" });
  }

  if (!paymentMethods || !String(paymentMethods).trim()) {
    return res.status(400).json({ error: "At least one payment method is required" });
  }

  let qtyNum = Number(quantity ?? 1);
  if (!Number.isFinite(qtyNum)) {
    return res.status(400).json({ error: "Number of swipes is invalid" });
  }
  // Always round down (e.g. 2.9 -> 2).
  qtyNum = Math.floor(qtyNum);
  if (qtyNum < 1 || qtyNum > 10) {
    return res.status(400).json({ error: "Number of swipes must be between 1 and 10" });
  }

  const toMinutes = (t) => {
    const [h, m] = String(t || "").split(":").map(Number);
    if ([h, m].some((n) => Number.isNaN(n))) return null;
    return h * 60 + m;
  };
  const minAllowed = 7 * 60; // 07:00
  const startMins = toMinutes(startTime);
  const endMins = toMinutes(endTime);
  if (startMins == null || endMins == null) {
    return res.status(400).json({ error: "Invalid time" });
  }
  if (startMins < minAllowed || endMins < minAllowed) {
    return res.status(400).json({ error: "Listings cannot be scheduled between 12:00 AM and 7:00 AM" });
  }

  if (mealPeriod) {
    const hours = getDiningHallHours(canonicalDiningHall, mealPeriod);
    if (!hours) {
      return res.status(400).json({ error: "That dining hall is closed for the selected meal period" });
    }
    const [openTime, closeTime] = hours;
    const openMins = toMinutes(openTime);
    const closeMins = toMinutes(closeTime);
    if (openMins == null || closeMins == null) {
      return res.status(400).json({ error: "Invalid dining hall hours" });
    }
    if (startMins < openMins || endMins > closeMins) {
      return res.status(400).json({ error: "Start/end time must fall within the selected dining hall's hours for that meal period" });
    }
  }

  const startDt = new Date(`${date}T${startTime}:00`);
  const endDt = new Date(`${date}T${endTime}:00`);
  if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
    return res.status(400).json({ error: "Invalid date/time" });
  }
  if (startDt < new Date()) {
    return res.status(400).json({ error: "Start time cannot be in the past" });
  }
  if (endDt <= startDt) {
    return res.status(400).json({ error: "End time must be after start time" });
  }
  let effectiveExpiresAt = null;
  if (type === "auction") {
    // Auction ends at the beginning of the meal window (start of range)
    const auctionEnd = new Date(startDt.getTime());
    if (Number.isNaN(auctionEnd.getTime())) {
      return res.status(400).json({ error: "Invalid auction end time" });
    }
    if (auctionEnd <= new Date()) {
      return res.status(400).json({ error: "Auction end time cannot be in the past" });
    }
    effectiveExpiresAt = auctionEnd.toISOString();
  } else if (expiresAt) {
    const expDt = new Date(expiresAt);
    if (Number.isNaN(expDt.getTime())) return res.status(400).json({ error: "Invalid auction end time" });
    if (expDt <= new Date()) return res.status(400).json({ error: "Auction end time cannot be in the past" });
    effectiveExpiresAt = expDt.toISOString();
  }

  const id = uuidv4();
  const initialCurrentBid = type === "auction" ? 0 : null;
  db.prepare(`
    INSERT INTO listings (id, seller_id, type, dining_hall, date, meal_period, start_time, end_time,
                          price, current_bid, reserve_price, quantity, description,
                          payment_methods, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.user.id,
    type,
    canonicalDiningHall,
    date,
    mealPeriod || null,
    startTime,
    endTime,
    price != null ? price : null,
    initialCurrentBid,
    reservePrice != null ? reservePrice : null,
    qtyNum,
    description || null,
    paymentMethods,
    effectiveExpiresAt
  );

  const listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(id);
  res.status(201).json({ listing });
});

// Update a listing (only by owner, only if still active)
router.put("/:id", requireAuth, (req, res) => {
  const listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(req.params.id);
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.seller_id !== req.user.id) return res.status(403).json({ error: "Not authorized" });
  if (listing.status !== "active") return res.status(400).json({ error: "Cannot update a non-active listing" });

  const { diningHall, date, mealPeriod, startTime, endTime: endTimeRaw, price, description, paymentMethods } = req.body;
  const endTime = !endTimeRaw ? null : (endTimeRaw === "00:00" ? "23:59" : endTimeRaw);

  db.prepare(`
    UPDATE listings SET
      dining_hall = COALESCE(?, dining_hall),
      date = COALESCE(?, date),
      meal_period = COALESCE(?, meal_period),
      start_time = COALESCE(?, start_time),
      end_time = COALESCE(?, end_time),
      price = COALESCE(?, price),
      description = COALESCE(?, description),
      payment_methods = COALESCE(?, payment_methods)
    WHERE id = ?
  `).run(
    diningHall || null, date || null, mealPeriod || null,
    startTime || null, endTime, price || null,
    description || null, paymentMethods || null, req.params.id
  );

  const updated = db.prepare("SELECT * FROM listings WHERE id = ?").get(req.params.id);
  res.json({ listing: updated });
});

// Cancel a listing
router.delete("/:id", requireAuth, (req, res) => {
  const listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(req.params.id);
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.seller_id !== req.user.id) return res.status(403).json({ error: "Not authorized" });

  db.transaction(() => {
    db.prepare("UPDATE listings SET status = 'cancelled' WHERE id = ?").run(req.params.id);

    // Cancel any pending negotiated offers tied to this listing.
    const pendingOffers = db.prepare(`
      SELECT id
      FROM transactions
      WHERE listing_id = ?
        AND type = 'negotiated'
        AND status = 'pending'
    `).all(req.params.id);
    if (pendingOffers.length) {
      db.prepare(`
        UPDATE transactions
        SET status = 'cancelled'
        WHERE listing_id = ?
          AND type = 'negotiated'
          AND status = 'pending'
      `).run(req.params.id);
      closeMessageChannelsForTransactionIds(db, pendingOffers.map((t) => t.id));
    }

    // Close any message channels that were opened for this listing (including negotiation threads).
    closeMessageChannelsForListingId(db, req.params.id);
  })();

  res.json({ message: "Listing cancelled" });
});

module.exports = router;
