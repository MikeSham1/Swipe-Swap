const express = require("express");
const { v4: uuidv4 } = require("uuid");
const db = require("../db");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const { normalizeDiningHallName, isDiningHallOpenOnDate } = require("../utils/diningHallHours");
const { insertMeetupBannerMessage } = require("../utils/meetupBanner");

const router = express.Router();

// Get open requests (browse requests for unavailable time/date slots)
router.get("/", optionalAuth, (req, res) => {
  const { diningHall, date, mealPeriod } = req.query;

  let sql = `
    SELECT r.*, u.first_name || ' ' || substr(u.last_name, 1, 1) AS requester_name, u.rating AS requester_rating
    FROM requests r
    JOIN users u ON r.requester_id = u.id
    WHERE r.status = 'open'
  `;
  const params = [];

  if (diningHall) {
    sql += " AND r.dining_hall = ?";
    params.push(diningHall);
  }
  if (date) {
    sql += " AND r.requested_date = ?";
    params.push(date);
  }
  if (mealPeriod) {
    sql += " AND r.meal_period = ?";
    params.push(mealPeriod);
  }

  sql += " ORDER BY r.created_at DESC";

  const requests = db.prepare(sql).all(...params);
  res.json({ requests });
});

// Create a request for a currently unavailable time/date
router.post("/", requireAuth, (req, res) => {
  const { diningHall, requestedDate, startTime, endTime, mealPeriod, maxPrice, description } = req.body;

  if (!diningHall || !requestedDate || !startTime || !endTime) {
    return res.status(400).json({ error: "Dining hall, date, start time, and end time are required" });
  }

  const canonicalDiningHall = normalizeDiningHallName(diningHall);
  if (!canonicalDiningHall || canonicalDiningHall === "Bruin Bowl" || canonicalDiningHall === "Food Trucks" || canonicalDiningHall === "Sack Lunch Program") {
    return res.status(400).json({ error: "That dining hall is not valid" });
  }
  if (!isDiningHallOpenOnDate(canonicalDiningHall, requestedDate)) {
    return res.status(400).json({ error: "That dining hall is closed on the selected date" });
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
    return res.status(400).json({ error: "Requests cannot be scheduled between 12:00 AM and 7:00 AM" });
  }

  const startDt = new Date(`${requestedDate}T${startTime}:00`);
  const endDt = new Date(`${requestedDate}T${endTime}:00`);
  if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
    return res.status(400).json({ error: "Invalid date/time" });
  }
  if (startDt < new Date()) {
    return res.status(400).json({ error: "Start time cannot be in the past" });
  }
  if (endDt <= startDt) {
    return res.status(400).json({ error: "End time must be after start time" });
  }

  const id = uuidv4();
  db.prepare(`
    INSERT INTO requests (id, requester_id, dining_hall, requested_date, start_time, end_time, meal_period, max_price, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, req.user.id, canonicalDiningHall, requestedDate, startTime, endTime, mealPeriod || null, maxPrice || null, description || null);

  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(id);
  res.status(201).json({ request });
});

// Fulfill a request (a seller offers to meet this request)
router.post("/:id/fulfill", requireAuth, (req, res) => {
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(req.params.id);
  if (!request) return res.status(404).json({ error: "Request not found" });
  if (request.status !== "open") return res.status(400).json({ error: "This request is no longer open" });
  if (request.requester_id === req.user.id) return res.status(400).json({ error: "Cannot fulfill your own request" });

  const { price, message } = req.body;

  const fulfill = db.transaction(() => {
    const listingId = uuidv4();
    db.prepare(`
      INSERT INTO listings (id, seller_id, type, dining_hall, date, meal_period, start_time, end_time, price, description, status)
      VALUES (?, ?, 'buy-now', ?, ?, ?, ?, ?, ?, ?, 'active')
    `).run(
      listingId, req.user.id, request.dining_hall, request.requested_date,
      request.meal_period, request.start_time, request.end_time,
      price || request.max_price, `Fulfilling request: ${request.description || ""}`.trim()
    );

    const txnId = uuidv4();
    db.prepare(`
      INSERT INTO transactions (id, listing_id, buyer_id, seller_id, amount, type, status)
      VALUES (?, ?, ?, ?, ?, 'negotiated', 'pending')
    `).run(txnId, listingId, request.requester_id, req.user.id, price || request.max_price);

    const channelId = uuidv4();
    db.prepare(`
      INSERT INTO message_channels (id, transaction_id, listing_id, user1_id, user2_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(channelId, txnId, listingId, req.user.id, request.requester_id);

    insertMeetupBannerMessage(db, channelId, {
      dining_hall: request.dining_hall,
      date: request.requested_date,
      start_time: request.start_time,
      end_time: request.end_time,
    });

    if (message) {
      const msgId = uuidv4();
      db.prepare(`
        INSERT INTO messages (id, channel_id, sender_id, content)
        VALUES (?, ?, ?, ?)
      `).run(msgId, channelId, req.user.id, message);
    }

    db.prepare("UPDATE requests SET status = 'fulfilled' WHERE id = ?").run(request.id);

    return { listingId, txnId, channelId };
  });

  const result = fulfill();

  res.status(201).json({
    message: "Request fulfilled! A transaction and messaging channel have been created.",
    ...result
  });
});

// Cancel a request (only by the requester)
router.delete("/:id", requireAuth, (req, res) => {
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(req.params.id);
  if (!request) return res.status(404).json({ error: "Request not found" });
  if (request.requester_id !== req.user.id) return res.status(403).json({ error: "Not authorized" });

  db.prepare("UPDATE requests SET status = 'cancelled' WHERE id = ?").run(req.params.id);
  res.json({ message: "Request cancelled" });
});

// Get current user's requests
router.get("/mine", requireAuth, (req, res) => {
  const requests = db.prepare("SELECT * FROM requests WHERE requester_id = ? ORDER BY created_at DESC").all(req.user.id);
  res.json({ requests });
});

module.exports = router;
