const express = require("express");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const LOCATION_TTL_HOURS = 2;

// Share temporary location for an accepted transaction
router.post("/transactions/:transactionId", requireAuth, (req, res) => {
  const { lat, lng, description } = req.body;

  if (lat == null || lng == null) {
    return res.status(400).json({ error: "Latitude and longitude are required" });
  }

  const txn = db.prepare("SELECT * FROM transactions WHERE id = ?").get(req.params.transactionId);
  if (!txn) return res.status(404).json({ error: "Transaction not found" });
  if (txn.buyer_id !== req.user.id && txn.seller_id !== req.user.id) {
    return res.status(403).json({ error: "Not authorized" });
  }
  if (txn.status !== "accepted") {
    return res.status(400).json({ error: "Location sharing is only available for accepted transactions" });
  }

  const expiresAt = new Date(Date.now() + LOCATION_TTL_HOURS * 60 * 60 * 1000).toISOString();

  db.prepare(`
    UPDATE transactions
    SET meetup_location_lat = ?, meetup_location_lng = ?, meetup_description = ?, location_expires_at = ?
    WHERE id = ?
  `).run(lat, lng, description || null, expiresAt, txn.id);

  res.json({
    message: `Location shared! It will expire in ${LOCATION_TTL_HOURS} hours.`,
    location: { lat, lng, description, expiresAt }
  });
});

// Get shared location for a transaction
router.get("/transactions/:transactionId", requireAuth, (req, res) => {
  const txn = db.prepare("SELECT * FROM transactions WHERE id = ?").get(req.params.transactionId);
  if (!txn) return res.status(404).json({ error: "Transaction not found" });
  if (txn.buyer_id !== req.user.id && txn.seller_id !== req.user.id) {
    return res.status(403).json({ error: "Not authorized" });
  }

  if (!txn.meetup_location_lat) {
    return res.status(404).json({ error: "No location has been shared for this transaction" });
  }

  if (txn.location_expires_at && new Date(txn.location_expires_at) < new Date()) {
    db.prepare(`
      UPDATE transactions SET meetup_location_lat = NULL, meetup_location_lng = NULL, meetup_description = NULL, location_expires_at = NULL
      WHERE id = ?
    `).run(txn.id);
    return res.status(410).json({ error: "Shared location has expired" });
  }

  res.json({
    location: {
      lat: txn.meetup_location_lat,
      lng: txn.meetup_location_lng,
      description: txn.meetup_description,
      expiresAt: txn.location_expires_at
    }
  });
});

// Clear shared location
router.delete("/transactions/:transactionId", requireAuth, (req, res) => {
  const txn = db.prepare("SELECT * FROM transactions WHERE id = ?").get(req.params.transactionId);
  if (!txn) return res.status(404).json({ error: "Transaction not found" });
  if (txn.buyer_id !== req.user.id && txn.seller_id !== req.user.id) {
    return res.status(403).json({ error: "Not authorized" });
  }

  db.prepare(`
    UPDATE transactions SET meetup_location_lat = NULL, meetup_location_lng = NULL, meetup_description = NULL, location_expires_at = NULL
    WHERE id = ?
  `).run(txn.id);

  res.json({ message: "Location cleared" });
});

module.exports = router;
