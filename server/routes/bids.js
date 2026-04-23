const express = require("express");
const { v4: uuidv4 } = require("uuid");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");
const { expireStaleListings } = require("../utils/listingExpiry");
const { insertMeetupBannerMessage } = require("../utils/meetupBanner");
const { insertAuctionWinnerMessage } = require("../utils/auctionWinnerMessage");
const { closeMessageChannelsForTransactionIds } = require("../utils/closeMessageChannels");

const router = express.Router();

// Get all bids for a listing
router.get("/listing/:listingId", (req, res) => {
  expireStaleListings(db);
  const listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(req.params.listingId);
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.type !== "auction") return res.status(400).json({ error: "This listing is not an auction" });

  const bids = db.prepare(`
    SELECT b.*, u.first_name || ' ' || substr(u.last_name, 1, 1) AS bidder_name
    FROM bids b
    JOIN users u ON b.bidder_id = u.id
    WHERE b.listing_id = ?
    ORDER BY b.amount DESC
  `).all(req.params.listingId);

  res.json({ bids, currentBid: listing.current_bid, reservePrice: listing.reserve_price });
});

// Place a bid on an auction listing
router.post("/listing/:listingId", requireAuth, (req, res) => {
  expireStaleListings(db);
  const { amount } = req.body;
  if (!amount) return res.status(400).json({ error: "Bid amount is required" });

  const id = uuidv4();
  let listing;
  try {
    db.transaction(() => {
      listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(req.params.listingId);
      if (!listing) {
        const err = new Error("Listing not found");
        err.statusCode = 404;
        throw err;
      }
      if (listing.type !== "auction") {
        const err = new Error("This listing is not an auction");
        err.statusCode = 400;
        throw err;
      }
      if (listing.status !== "active") {
        const err = new Error("This auction is no longer active");
        err.statusCode = 400;
        throw err;
      }
      if (listing.seller_id === req.user.id) {
        const err = new Error("Cannot bid on your own listing");
        err.statusCode = 400;
        throw err;
      }

      const endByMealTime = new Date(`${listing.date}T${listing.end_time}:00`);
      if (
        (listing.expires_at && new Date(listing.expires_at) < new Date())
        || (listing.date && listing.end_time && !Number.isNaN(endByMealTime.getTime()) && endByMealTime < new Date())
      ) {
        db.prepare("UPDATE listings SET status = 'expired' WHERE id = ?").run(listing.id);
        const err = new Error("This auction has expired");
        err.statusCode = 400;
        throw err;
      }

      // Prevent the same user from bidding twice in a row on the same listing.
      const lastBid = db.prepare(
        "SELECT * FROM bids WHERE listing_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1"
      ).get(listing.id);
      if (lastBid && lastBid.bidder_id === req.user.id) {
        const err = new Error("You are already the most recent bidder on this auction");
        err.statusCode = 400;
        throw err;
      }

      const currentBid = Number(listing.current_bid || 0);
      const bidAmt = Number(amount);
      if (!Number.isFinite(bidAmt)) {
        const err = new Error("Bid amount must be a number");
        err.statusCode = 400;
        throw err;
      }
      if (bidAmt <= currentBid) {
        const err = new Error(`Bid must be higher than current bid of $${listing.current_bid}`);
        err.statusCode = 400;
        throw err;
      }

      db.prepare("INSERT INTO bids (id, listing_id, bidder_id, amount) VALUES (?, ?, ?, ?)").run(
        id, listing.id, req.user.id, bidAmt
      );
      // Guard against any concurrent update changing status between read and write.
      const update = db.prepare(`
        UPDATE listings
        SET current_bid = ?
        WHERE id = ?
          AND status = 'active'
      `).run(bidAmt, listing.id);
      if (update.changes !== 1) {
        const err = new Error("This auction is no longer active");
        err.statusCode = 400;
        throw err;
      }
    }).immediate();
  } catch (e) {
    const code = e?.statusCode || 500;
    return res.status(code).json({ error: e?.message || "Failed to place bid" });
  }

  const bid = db.prepare("SELECT * FROM bids WHERE id = ?").get(id);
  const meetsReserve = !listing.reserve_price || Number(amount) >= listing.reserve_price;

  res.status(201).json({
    bid,
    meetsReserve,
    message: meetsReserve
      ? "Bid placed successfully — reserve price met!"
      : "Bid placed, but reserve price has not been met yet"
  });
});

// Accept the highest bid (seller only) — ends the auction
router.post("/listing/:listingId/accept", requireAuth, (req, res) => {
  const listing = db.prepare("SELECT * FROM listings WHERE id = ?").get(req.params.listingId);
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.seller_id !== req.user.id) return res.status(403).json({ error: "Only the seller can accept bids" });
  if (listing.type !== "auction") return res.status(400).json({ error: "This listing is not an auction" });

  const highestBid = db.prepare(
    "SELECT * FROM bids WHERE listing_id = ? ORDER BY amount DESC LIMIT 1"
  ).get(listing.id);

  if (!highestBid) return res.status(400).json({ error: "No bids to accept" });

  if (listing.reserve_price && highestBid.amount < listing.reserve_price) {
    return res.status(400).json({
      error: `Highest bid ($${highestBid.amount}) does not meet reserve price`
    });
  }

  const acceptBid = db.transaction(() => {
    const claim = db.prepare(`
      UPDATE listings
      SET status = 'sold'
      WHERE id = ?
        AND status = 'active'
        AND type = 'auction'
    `).run(listing.id);
    if (claim.changes !== 1) {
      const err = new Error("This auction is no longer active");
      err.statusCode = 400;
      throw err;
    }

    const txnId = uuidv4();
    db.prepare(`
      INSERT INTO transactions (id, listing_id, buyer_id, seller_id, amount, type, status)
      VALUES (?, ?, ?, ?, ?, 'auction', 'accepted')
    `).run(txnId, listing.id, highestBid.bidder_id, listing.seller_id, highestBid.amount);

    const channelId = uuidv4();
    db.prepare(`
      INSERT INTO message_channels (id, transaction_id, listing_id, user1_id, user2_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(channelId, txnId, listing.id, listing.seller_id, highestBid.bidder_id);

    insertMeetupBannerMessage(db, channelId, listing);
    insertAuctionWinnerMessage(db, channelId, listing, highestBid.amount, highestBid.bidder_id);

    // If there were negotiated (pending) offer threads for this listing, cancel and close them.
    const pendingOffers = db.prepare(`
      SELECT id
      FROM transactions
      WHERE listing_id = ?
        AND type = 'negotiated'
        AND status = 'pending'
    `).all(listing.id);
    if (pendingOffers.length) {
      db.prepare(`
        UPDATE transactions
        SET status = 'cancelled'
        WHERE listing_id = ?
          AND type = 'negotiated'
          AND status = 'pending'
      `).run(listing.id);
      closeMessageChannelsForTransactionIds(db, pendingOffers.map((t) => t.id));
    }

    return { txnId, channelId };
  });

  try {
    const { txnId, channelId } = acceptBid.immediate();
    return res.json({
      message: "Bid accepted! Transaction created and messaging channel opened.",
      transactionId: txnId,
      channelId
    });
  } catch (e) {
    const code = e?.statusCode || 500;
    return res.status(code).json({ error: e?.message || "Failed to accept bid" });
  }
});

// Get bids by current user
router.get("/mine", requireAuth, (req, res) => {
  expireStaleListings(db);
  const bids = db.prepare(`
    SELECT b.*, l.dining_hall, l.date, l.start_time, l.end_time, l.current_bid, l.reserve_price, l.status AS listing_status
    FROM bids b
    JOIN listings l ON b.listing_id = l.id
    WHERE b.bidder_id = ?
    ORDER BY b.created_at DESC
  `).all(req.user.id);

  res.json({ bids });
});

module.exports = router;
