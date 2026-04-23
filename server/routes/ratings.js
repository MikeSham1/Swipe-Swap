const express = require("express");
const { v4: uuidv4 } = require("uuid");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// Submit a rating after a completed exchange
router.post("/", requireAuth, (req, res) => {
  const { transactionId, rating, comment } = req.body;

  if (!transactionId || !rating) {
    return res.status(400).json({ error: "Transaction ID and rating are required" });
  }
  if (rating < 1 || rating > 5) {
    return res.status(400).json({ error: "Rating must be between 1 and 5" });
  }

  const txn = db.prepare("SELECT * FROM transactions WHERE id = ?").get(transactionId);
  if (!txn) return res.status(404).json({ error: "Transaction not found" });
  if (txn.status !== "completed") {
    return res.status(400).json({ error: "Can only rate completed transactions" });
  }
  if (txn.buyer_id !== req.user.id && txn.seller_id !== req.user.id) {
    return res.status(403).json({ error: "You are not part of this transaction" });
  }

  const toUserId = txn.buyer_id === req.user.id ? txn.seller_id : txn.buyer_id;

  const existingRating = db.prepare(
    "SELECT id FROM ratings WHERE transaction_id = ? AND from_user_id = ?"
  ).get(transactionId, req.user.id);

  if (existingRating) {
    return res.status(409).json({ error: "This transaction has already been rated" });
  }

  const submitRating = db.transaction(() => {
    const id = uuidv4();
    db.prepare(`
      INSERT INTO ratings (id, transaction_id, from_user_id, to_user_id, rating, comment)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, transactionId, req.user.id, toUserId, rating, comment || null);

    const stats = db.prepare(
      "SELECT AVG(rating) AS avg_rating, COUNT(*) AS count FROM ratings WHERE to_user_id = ?"
    ).get(toUserId);

    db.prepare("UPDATE users SET rating = ?, rating_count = ? WHERE id = ?")
      .run(Math.round(stats.avg_rating * 10) / 10, stats.count, toUserId);

    return id;
  });

  const ratingId = submitRating();
  const newRating = db.prepare("SELECT * FROM ratings WHERE id = ?").get(ratingId);

  res.status(201).json({ rating: newRating, message: "Rating submitted successfully" });
});

// Get ratings for a user
router.get("/user/:userId", (req, res) => {
  const ratings = db.prepare(`
    SELECT r.*, u.first_name || ' ' || substr(u.last_name, 1, 1) AS from_user_name
    FROM ratings r
    JOIN users u ON r.from_user_id = u.id
    WHERE r.to_user_id = ?
    ORDER BY r.created_at DESC
  `).all(req.params.userId);

  const user = db.prepare("SELECT rating, rating_count FROM users WHERE id = ?").get(req.params.userId);

  res.json({
    ratings,
    averageRating: user?.rating || 0,
    totalRatings: user?.rating_count || 0
  });
});

// Check if current user can rate a transaction
router.get("/can-rate/:transactionId", requireAuth, (req, res) => {
  const txn = db.prepare("SELECT * FROM transactions WHERE id = ?").get(req.params.transactionId);
  if (!txn) return res.status(404).json({ error: "Transaction not found" });

  const isParticipant = txn.buyer_id === req.user.id || txn.seller_id === req.user.id;
  const isCompleted = txn.status === "completed";
  const existingRating = db.prepare(
    "SELECT id FROM ratings WHERE transaction_id = ? AND from_user_id = ?"
  ).get(req.params.transactionId, req.user.id);

  res.json({
    canRate: isParticipant && isCompleted && !existingRating,
    reason: !isParticipant
      ? "Not a participant"
      : !isCompleted
        ? "Transaction not completed"
        : existingRating
          ? "Already rated"
          : null
  });
});

module.exports = router;
