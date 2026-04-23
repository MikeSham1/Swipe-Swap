const express = require("express");
const { v4: uuidv4 } = require("uuid");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");
const { insertMeetupBannerMessage } = require("../utils/meetupBanner");
const { insertBuyNowPurchaseMessage } = require("../utils/buyNowPurchaseMessage");
const { getDiningHallHours, normalizeDiningHallName } = require("../utils/diningHallHours");
const { closeMessageChannelsForTransactionIds } = require("../utils/closeMessageChannels");

const router = express.Router();

function toMinutes(t) {
  const [h, m] = String(t || "").split(":").map(Number);
  if ([h, m].some((n) => Number.isNaN(n))) return null;
  return h * 60 + m;
}

function validateListingHours(listing) {
  if (!listing) return { ok: false, error: "Listing not found" };
  if (!listing.meal_period) return { ok: true };

  const canonicalHall = normalizeDiningHallName(listing.dining_hall);
  const hours = getDiningHallHours(canonicalHall, listing.meal_period);
  if (!hours) return { ok: false, error: "Listing is not valid for that dining hall and meal period" };

  const [openTime, closeTime] = hours;
  const openM = toMinutes(openTime);
  const closeM = toMinutes(closeTime);
  const startM = toMinutes(listing.start_time);
  const endM = toMinutes(listing.end_time);
  if ([openM, closeM, startM, endM].some((x) => x == null)) {
    return { ok: false, error: "Listing has invalid time data" };
  }
  if (startM < openM || endM > closeM) {
    return { ok: false, error: "Listing time falls outside dining hall hours for that meal period" };
  }
  return { ok: true };
}

function closeMessageChannelsForTransactionIdsLocal(transactionIds = []) {
  return closeMessageChannelsForTransactionIds(db, transactionIds);
}

// Buy now — instantly purchase a listing at the listed price
router.post("/buy-now", requireAuth, (req, res) => {
  const { listingId, paymentMethod } = req.body;

  if (!listingId) return res.status(400).json({ error: "Listing ID is required" });

  const listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(listingId);
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.type !== "buy-now") return res.status(400).json({ error: "This listing is not a buy-now listing" });
  if (listing.status !== "active") return res.status(400).json({ error: "This listing is no longer available" });
  if (listing.seller_id === req.user.id) return res.status(400).json({ error: "Cannot buy your own listing" });

  const hoursCheck = validateListingHours(listing);
  if (!hoursCheck.ok) return res.status(400).json({ error: hoursCheck.error });

  const buyNow = db.transaction(() => {
    const txnId = uuidv4();
    // Claim the listing atomically to prevent double-sells.
    const claim = db.prepare(`
      UPDATE listings
      SET status = 'sold'
      WHERE id = ?
        AND status = 'active'
        AND type = 'buy-now'
    `).run(listing.id);
    if (claim.changes !== 1) {
      const fresh = db.prepare("SELECT status FROM listings WHERE id = ?").get(listing.id);
      const status = fresh?.status || "unknown";
      const err = new Error(`Listing is no longer available (status: ${status})`);
      err.statusCode = 400;
      throw err;
    }

    db.prepare(`
      INSERT INTO transactions (id, listing_id, buyer_id, seller_id, amount, type, status, payment_method)
      VALUES (?, ?, ?, ?, ?, 'buy-now', 'accepted', ?)
    `).run(txnId, listing.id, req.user.id, listing.seller_id, listing.price, paymentMethod || null);

    const channelId = uuidv4();
    db.prepare(`
      INSERT INTO message_channels (id, transaction_id, listing_id, user1_id, user2_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(channelId, txnId, listing.id, listing.seller_id, req.user.id);

    insertMeetupBannerMessage(db, channelId, listing);
    try {
      insertBuyNowPurchaseMessage(db, channelId, listing, req.user.id);
    } catch (e) {
      // Never fail a purchase due to an automated intro message.
      // (e.g., if a reserved-format DB trigger blocks it or schema drift occurs)
      console.error("Buy-now intro message failed:", e?.message || e);
    }

    // If the seller had active negotiation threads with other buyers for this same listing,
    // close them once the listing is sold via Buy Now.
    const otherPendingOffers = db.prepare(`
      SELECT id
      FROM transactions
      WHERE listing_id = ?
        AND type = 'negotiated'
        AND status = 'pending'
    `).all(listing.id);
    if (otherPendingOffers.length) {
      db.prepare(`
        UPDATE transactions
        SET status = 'cancelled'
        WHERE listing_id = ?
          AND type = 'negotiated'
          AND status = 'pending'
      `).run(listing.id);
      closeMessageChannelsForTransactionIdsLocal(otherPendingOffers.map((t) => t.id));
    }

    return { txnId, channelId };
  });

  try {
    const { txnId, channelId } = buyNow.immediate();
    return res.status(201).json({
      message: "Purchase successful! A messaging channel has been created to coordinate the exchange.",
      transactionId: txnId,
      channelId,
      amount: listing.price
    });
  } catch (e) {
    const code = e?.statusCode || (String(e?.message || "").includes("no longer available") ? 400 : 500);
    return res.status(code).json({ error: e?.message || "Purchase failed" });
  }
});

// Negotiate price via PM (create pending transaction + messaging channel)
router.post("/negotiate", requireAuth, (req, res) => {
  const { listingId, offerAmount, message } = req.body;

  if (!listingId || !offerAmount) {
    return res.status(400).json({ error: "Listing ID and offer amount are required" });
  }

  const listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(listingId);
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.status !== "active") return res.status(400).json({ error: "This listing is no longer available" });
  if (listing.seller_id === req.user.id) return res.status(400).json({ error: "Cannot negotiate on your own listing" });
  if (listing.type !== "buy-now") return res.status(400).json({ error: "Negotiation is only available for buy-now listings" });

  const offer = Number(offerAmount);
  const price = Number(listing.price);
  if (!Number.isFinite(offer) || offer <= 0) {
    return res.status(400).json({ error: "Offer amount must be a positive number" });
  }
  if (Number.isFinite(price) && offer > price) {
    return res.status(400).json({ error: "Offer cannot be higher than the listing price" });
  }

  const hoursCheck = validateListingHours(listing);
  if (!hoursCheck.ok) return res.status(400).json({ error: hoursCheck.error });

  const negotiate = db.transaction(() => {
    const txnId = uuidv4();
    db.prepare(`
      INSERT INTO transactions (id, listing_id, buyer_id, seller_id, amount, type, status)
      VALUES (?, ?, ?, ?, ?, 'negotiated', 'pending')
    `).run(txnId, listing.id, req.user.id, listing.seller_id, offerAmount);

    const channelId = uuidv4();
    db.prepare(`
      INSERT INTO message_channels (id, transaction_id, listing_id, user1_id, user2_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(channelId, txnId, listing.id, listing.seller_id, req.user.id);

    insertMeetupBannerMessage(db, channelId, listing);

    // Always include the offer as the first buyer message in the chat.
    const offerMsgId = uuidv4();
    db.prepare(`
      INSERT INTO messages (id, channel_id, sender_id, content)
      VALUES (?, ?, ?, ?)
    `).run(
      offerMsgId,
      channelId,
      req.user.id,
      `I would like to offer $${offer.toFixed(2)} per swipe.`
    );

    if (message) {
      const msgId = uuidv4();
      db.prepare(`
        INSERT INTO messages (id, channel_id, sender_id, content)
        VALUES (?, ?, ?, ?)
      `).run(msgId, channelId, req.user.id, message);
    }

    return { txnId, channelId };
  });

  const { txnId, channelId } = negotiate();

  res.status(201).json({
    message: "Negotiation started! Use the messaging channel to discuss terms.",
    transactionId: txnId,
    channelId
  });
});

// Accept a pending offer/negotiation (seller accepts)
router.post("/:id/accept", requireAuth, (req, res) => {
  const txn = db.prepare("SELECT * FROM transactions WHERE id = ?").get(req.params.id);
  if (!txn) return res.status(404).json({ error: "Transaction not found" });
  if (txn.seller_id !== req.user.id) return res.status(403).json({ error: "Only the seller can accept offers" });
  if (txn.status !== "pending") return res.status(400).json({ error: "This offer is not pending" });

  const listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(txn.listing_id);
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.seller_id !== req.user.id) return res.status(403).json({ error: "Only the seller can accept offers" });
  if (listing.status !== "active") return res.status(400).json({ error: "This listing is no longer available" });

  const otherPendingOffers = db.prepare(`
    SELECT id
    FROM transactions
    WHERE listing_id = ?
      AND type = 'negotiated'
      AND status = 'pending'
      AND id != ?
  `).all(listing.id, txn.id);

  // Accepting an offer should behave like an instant purchase: mark the listing as sold,
  // accept this transaction, cancel competing pending offers, and close those stale channels.
  try {
    db.transaction(() => {
      const claim = db.prepare(`
        UPDATE listings
        SET status = 'sold'
        WHERE id = ?
          AND status = 'active'
      `).run(listing.id);
      if (claim.changes !== 1) {
        const err = new Error("This listing is no longer available");
        err.statusCode = 400;
        throw err;
      }
      db.prepare("UPDATE transactions SET status = 'accepted' WHERE id = ? AND status = 'pending'").run(txn.id);
    db.prepare(`
      UPDATE transactions
      SET status = 'cancelled'
      WHERE listing_id = ?
        AND type = 'negotiated'
        AND status = 'pending'
        AND id != ?
    `).run(listing.id, txn.id);

    closeMessageChannelsForTransactionIdsLocal(otherPendingOffers.map((t) => t.id));
    }).immediate();
  } catch (e) {
    const code = e?.statusCode || 500;
    return res.status(code).json({ error: e?.message || "Failed to accept offer" });
  }

  const channel = db.prepare("SELECT * FROM message_channels WHERE transaction_id = ?").get(txn.id);

  res.json({
    message: "Offer accepted! You can now share your location for the meetup.",
    transactionId: txn.id,
    channelId: channel?.id
  });
});

// Mark transaction as completed (either party)
router.post("/:id/complete", requireAuth, (req, res) => {
  const txn = db.prepare("SELECT * FROM transactions WHERE id = ?").get(req.params.id);
  if (!txn) return res.status(404).json({ error: "Transaction not found" });
  if (txn.buyer_id !== req.user.id && txn.seller_id !== req.user.id) {
    return res.status(403).json({ error: "Not authorized" });
  }
  if (txn.status !== "accepted" && txn.status !== "completed") {
    return res.status(400).json({ error: "Transaction must be accepted before completing" });
  }

  const result = db.transaction(() => {
    // Idempotency: if already completed, just report state.
    const fresh = db.prepare("SELECT * FROM transactions WHERE id = ?").get(txn.id);
    if (!fresh) {
      const err = new Error("Transaction not found");
      err.statusCode = 404;
      throw err;
    }
    if (fresh.status === "completed") {
      return { completed: true, myConfirmed: true, otherConfirmed: true };
    }

    // Record this user's confirmation.
    db.prepare(`
      INSERT OR IGNORE INTO transaction_completion_confirmations (transaction_id, user_id)
      VALUES (?, ?)
    `).run(fresh.id, req.user.id);

    const myConfirmedRow = db.prepare(`
      SELECT 1 FROM transaction_completion_confirmations
      WHERE transaction_id = ? AND user_id = ?
      LIMIT 1
    `).get(fresh.id, req.user.id);
    const otherUserId = String(req.user.id) === String(fresh.buyer_id) ? fresh.seller_id : fresh.buyer_id;
    const otherConfirmedRow = db.prepare(`
      SELECT 1 FROM transaction_completion_confirmations
      WHERE transaction_id = ? AND user_id = ?
      LIMIT 1
    `).get(fresh.id, otherUserId);

    const myConfirmed = !!myConfirmedRow;
    const otherConfirmed = !!otherConfirmedRow;

    if (myConfirmed && otherConfirmed) {
      // Transition to completed exactly once.
      const didUpdate = db.prepare(`
        UPDATE transactions
        SET status = 'completed', completed_at = COALESCE(completed_at, datetime('now'))
        WHERE id = ?
          AND status = 'accepted'
      `).run(fresh.id);
      if (didUpdate.changes === 1) {
        db.prepare("UPDATE users SET total_transactions = total_transactions + 1 WHERE id IN (?, ?)").run(
          fresh.buyer_id,
          fresh.seller_id
        );
      }
      return { completed: true, myConfirmed, otherConfirmed };
    }

    return { completed: false, myConfirmed, otherConfirmed };
  })();

  return res.json({
    message: result.completed
      ? "Transaction completed!"
      : "Marked complete. Waiting for the other person to confirm.",
    transactionId: txn.id,
    ...result
  });
});

// Cancel a transaction
router.post("/:id/cancel", requireAuth, (req, res) => {
  const txn = db.prepare("SELECT * FROM transactions WHERE id = ?").get(req.params.id);
  if (!txn) return res.status(404).json({ error: "Transaction not found" });
  if (txn.buyer_id !== req.user.id && txn.seller_id !== req.user.id) {
    return res.status(403).json({ error: "Not authorized" });
  }
  if (txn.status === "completed") return res.status(400).json({ error: "Cannot cancel a completed transaction" });

  const cancel = db.transaction(() => {
    db.prepare("UPDATE transactions SET status = 'cancelled' WHERE id = ?").run(txn.id);

    // Only reactivate the listing if there is no other accepted/completed transaction for it.
    const stillSold = db.prepare(`
      SELECT 1
      FROM transactions
      WHERE listing_id = ?
        AND id != ?
        AND status IN ('accepted', 'completed')
      LIMIT 1
    `).get(txn.listing_id, txn.id);
    if (!stillSold) {
      db.prepare("UPDATE listings SET status = 'active' WHERE id = ?").run(txn.listing_id);
    }

    closeMessageChannelsForTransactionIdsLocal([txn.id]);
  });

  cancel.immediate();

  res.json({ message: "Transaction cancelled" });
});

// Get current user's transactions
router.get("/mine", requireAuth, (req, res) => {
  const transactions = db.prepare(`
    SELECT t.*,
      l.dining_hall, l.date, l.start_time, l.end_time, l.type AS listing_type,
      buyer.first_name || ' ' || substr(buyer.last_name, 1, 1) AS buyer_name,
      seller.first_name || ' ' || substr(seller.last_name, 1, 1) AS seller_name,
      EXISTS(SELECT 1 FROM ratings ra WHERE ra.transaction_id = t.id) AS has_been_rated,
      CASE WHEN r.id IS NULL THEN 0 ELSE 1 END AS has_rated_by_me,
      EXISTS(
        SELECT 1 FROM transaction_completion_confirmations c
        WHERE c.transaction_id = t.id AND c.user_id = ?
      ) AS has_marked_complete_by_me,
      EXISTS(
        SELECT 1 FROM transaction_completion_confirmations c
        WHERE c.transaction_id = t.id
          AND c.user_id = CASE WHEN t.buyer_id = ? THEN t.seller_id ELSE t.buyer_id END
      ) AS has_marked_complete_by_other
    FROM transactions t
    JOIN listings l ON t.listing_id = l.id
    JOIN users buyer ON t.buyer_id = buyer.id
    JOIN users seller ON t.seller_id = seller.id
    LEFT JOIN ratings r ON r.transaction_id = t.id AND r.from_user_id = ?
    WHERE t.buyer_id = ? OR t.seller_id = ?
    ORDER BY t.created_at DESC
  `).all(req.user.id, req.user.id, req.user.id, req.user.id, req.user.id);

  res.json({ transactions });
});

// Get a specific transaction
router.get("/:id", requireAuth, (req, res) => {
  const txn = db.prepare(`
    SELECT t.*,
      l.dining_hall, l.date, l.start_time, l.end_time, l.type AS listing_type,
      buyer.first_name || ' ' || substr(buyer.last_name, 1, 1) AS buyer_name,
      seller.first_name || ' ' || substr(seller.last_name, 1, 1) AS seller_name
    FROM transactions t
    JOIN listings l ON t.listing_id = l.id
    JOIN users buyer ON t.buyer_id = buyer.id
    JOIN users seller ON t.seller_id = seller.id
    WHERE t.id = ?
  `).get(req.params.id);

  if (!txn) return res.status(404).json({ error: "Transaction not found" });
  if (txn.buyer_id !== req.user.id && txn.seller_id !== req.user.id) {
    return res.status(403).json({ error: "Not authorized" });
  }

  const otherUserId = String(req.user.id) === String(txn.buyer_id) ? txn.seller_id : txn.buyer_id;
  const myConfirmed = !!db.prepare(`
    SELECT 1 FROM transaction_completion_confirmations
    WHERE transaction_id = ? AND user_id = ?
    LIMIT 1
  `).get(txn.id, req.user.id);
  const otherConfirmed = !!db.prepare(`
    SELECT 1 FROM transaction_completion_confirmations
    WHERE transaction_id = ? AND user_id = ?
    LIMIT 1
  `).get(txn.id, otherUserId);

  res.json({ transaction: { ...txn, my_completed_confirmation: myConfirmed, other_completed_confirmation: otherConfirmed } });
});

module.exports = router;
