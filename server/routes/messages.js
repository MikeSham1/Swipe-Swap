const express = require("express");
const { v4: uuidv4 } = require("uuid");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");
const { expireStaleListings } = require("../utils/listingExpiry");
const { closeMessageChannelsForTransactionIds, closeMessageChannelsByIds } = require("../utils/closeMessageChannels");
const { isAuctionWinnerMessageContent } = require("../utils/auctionWinnerMessage");

const router = express.Router();

const SYSTEM_USER_ID = "system";
const RATE_REMINDER_MESSAGE =
  "The meal time for this swipe has passed. Please rate each other to help the community!";

// Reserve the exact automated auction-winning template so users can't impersonate it.
function isReservedAuctionWinnerTemplate(content) {
  if (!content || typeof content !== "string") return false;
  const trimmed = content.trim();
  if (!trimmed) return false;

  // Normalize whitespace so users can't bypass with extra spaces/newlines.
  const normalized = trimmed.replace(/\s+/g, " ");

  // Matches: "I won the auction for X swipes at $Y/per swipe for Z date."
  // - X: integer
  // - Y: number (integer or decimals), optional space after $
  // - Z: M/D/YYYY (or MM/DD/YYYY)
  const re = /^i won the auction for \d+ swipes at \$\s*\d+(?:\.\d+)?\/per swipe for \d{1,2}\/\d{1,2}\/\d{4} date\.$/i;
  return re.test(normalized);
}

function isReservedBuyNowPurchaseTemplate(content) {
  if (!content || typeof content !== "string") return false;
  const trimmed = content.trim();
  if (!trimmed) return false;

  const normalized = trimmed.replace(/\s+/g, " ");

  // Matches: "I would like to buy your listing for X swipe(s) at Y for $Z/per swipe."
  // - X: integer
  // - Y: any non-empty text (dining hall/location)
  // - Z: number (integer or decimals), optional space after $
  const re = /^i would like to buy your listing for \d+ swipe(?:s)? at .+ for \$\s*\d+(?:\.\d+)?\/per swipe\.$/i;
  return re.test(normalized);
}

// After meal time has expired for a completed transaction, send a one-time rate reminder in the channel.
function maybeSendRateReminders(userId) {
  const channels = db.prepare(`
    SELECT mc.id AS channel_id, mc.transaction_id
    FROM message_channels mc
    WHERE (mc.user1_id = ? OR mc.user2_id = ?) AND mc.transaction_id IS NOT NULL
  `).all(userId, userId);

  const now = new Date();

  for (const row of channels) {
    const txn = db.prepare("SELECT * FROM transactions WHERE id = ?").get(row.transaction_id);
    if (!txn || txn.status !== "completed") continue;

    const reminderSent = db.prepare("SELECT 1 FROM rate_reminders WHERE transaction_id = ?").get(row.transaction_id);
    if (reminderSent) continue;

    const listing = db.prepare("SELECT date, end_time FROM listings WHERE id = ?").get(txn.listing_id);
    if (!listing || !listing.date || !listing.end_time) continue;

    const mealEnd = new Date(`${listing.date}T${listing.end_time}:00`);
    if (Number.isNaN(mealEnd.getTime()) || mealEnd > now) continue;

    db.transaction(() => {
      const msgId = uuidv4();
      db.prepare(`
        INSERT INTO messages (id, channel_id, sender_id, content)
        VALUES (?, ?, ?, ?)
      `).run(msgId, row.channel_id, SYSTEM_USER_ID, RATE_REMINDER_MESSAGE);
      db.prepare("INSERT OR IGNORE INTO rate_reminders (transaction_id) VALUES (?)").run(row.transaction_id);
    })();
  }
}

// Get all messaging channels for the current user (read-only; does not mark any channel as read).
// Same for sender and recipient: only opening a specific conversation marks it read.
router.get("/channels", requireAuth, (req, res) => {
  // Ensure auto-expired listings (and their stale channels) are cleaned up
  // even if the user only visits Messages.
  expireStaleListings(db);

  // Backfill cleanup for legacy/stale negotiation threads:
  // if a negotiated transaction is still pending but its listing is no longer active
  // (cancelled/expired/sold/deleted), close the message channel and cancel the txn.
  const stalePendingNegotiations = db.prepare(`
    SELECT t.id
    FROM transactions t
    LEFT JOIN listings l ON l.id = t.listing_id
    WHERE t.type = 'negotiated'
      AND t.status = 'pending'
      AND (l.id IS NULL OR l.status != 'active')
  `).all();
  if (stalePendingNegotiations.length) {
    const txnIds = stalePendingNegotiations.map((r) => r.id);
    db.transaction(() => {
      db.prepare(`
        UPDATE transactions
        SET status = 'cancelled'
        WHERE type = 'negotiated'
          AND status = 'pending'
          AND id IN (${txnIds.map(() => "?").join(",")})
      `).run(...txnIds);
      closeMessageChannelsForTransactionIds(db, txnIds);
    })();
  }

  maybeSendRateReminders(req.user.id);

  const channels = db.prepare(`
    SELECT mc.*,
      u1.first_name || ' ' || substr(u1.last_name, 1, 1) AS user1_name,
      u2.first_name || ' ' || substr(u2.last_name, 1, 1) AS user2_name,
      l.dining_hall, l.date, l.start_time, l.end_time, l.quantity,
      t.status AS transaction_status, t.amount,
      (SELECT content FROM messages WHERE channel_id = mc.id ORDER BY created_at DESC LIMIT 1) AS last_message,
      (SELECT sender_id FROM messages WHERE channel_id = mc.id ORDER BY created_at DESC LIMIT 1) AS last_message_sender_id,
      (SELECT created_at FROM messages WHERE channel_id = mc.id ORDER BY created_at DESC LIMIT 1) AS last_message_at,
      (SELECT COUNT(*) FROM messages WHERE channel_id = mc.id AND sender_id != ? AND read = 0) AS unread_count
    FROM message_channels mc
    JOIN users u1 ON mc.user1_id = u1.id
    JOIN users u2 ON mc.user2_id = u2.id
    LEFT JOIN listings l ON mc.listing_id = l.id
    LEFT JOIN transactions t ON mc.transaction_id = t.id
    WHERE mc.user1_id = ? OR mc.user2_id = ?
    ORDER BY (last_message_at IS NULL), last_message_at DESC
  `).all(req.user.id, req.user.id, req.user.id);

  const hidden = db.prepare("SELECT channel_id FROM channel_unread_hidden WHERE user_id = ?")
    .all(req.user.id);
  const hiddenSet = new Set((hidden || []).map((r) => r.channel_id));

  const channelsWithBadge = channels.map((ch) => ({
    ...ch,
    unread_count: ch.unread_count || 0,
    marked_unread_by_me: hiddenSet.has(ch.id)
  }));

  res.json({ channels: channelsWithBadge });
});

// Get messages in a channel. Mark as read when opening (for both sender and recipient:
// the other participant's messages are marked read; unread count and red tab update accordingly).
router.get("/channels/:channelId", requireAuth, (req, res) => {
const channel = db.prepare(`
  SELECT mc.*, t.status AS transaction_status
  FROM message_channels mc
  LEFT JOIN transactions t ON mc.transaction_id = t.id
  WHERE mc.id = ?
`).get(req.params.channelId);
  if (!channel) return res.status(404).json({ error: "Channel not found" });
  if (channel.user1_id !== req.user.id && channel.user2_id !== req.user.id) {
    return res.status(403).json({ error: "Not authorized to view this conversation" });
  }

  maybeSendRateReminders(req.user.id);

  db.prepare(`
    UPDATE messages SET read = 1, read_at = COALESCE(read_at, datetime('now'))
    WHERE channel_id = ? AND sender_id != ?
  `).run(req.params.channelId, req.user.id);
  db.prepare("DELETE FROM channel_unread_hidden WHERE channel_id = ? AND user_id = ?")
    .run(req.params.channelId, req.user.id);

  const messages = db.prepare(`
    SELECT m.*, COALESCE(u.first_name || ' ' || substr(u.last_name, 1, 1), 'System') AS sender_name
    FROM messages m
    LEFT JOIN users u ON m.sender_id = u.id
    WHERE m.channel_id = ?
    ORDER BY m.created_at ASC
  `).all(req.params.channelId);

  res.json({ channel, messages });
});

// Send a message in a channel
router.post("/channels/:channelId", requireAuth, (req, res) => {
  const { content } = req.body;
  if (!content || !content.trim()) return res.status(400).json({ error: "Message content is required" });

  if (isReservedAuctionWinnerTemplate(content) || isReservedBuyNowPurchaseTemplate(content)) {
    return res.status(400).json({
      error: "This message format is reserved for automated transaction messages."
    });
  }

  const words = content.trim().split(/\s+/).filter(Boolean);
  if (words.length > 200) {
    return res.status(400).json({ error: "Message is limited to 200 words" });
  }

  if (isAuctionWinnerMessageContent(content)) {
    return res.status(400).json({ error: "This message format is reserved for automated auction wins." });
  }

  const channel = db.prepare("SELECT * FROM message_channels WHERE id = ?").get(req.params.channelId);
  if (!channel) return res.status(404).json({ error: "Channel not found" });
  if (channel.user1_id !== req.user.id && channel.user2_id !== req.user.id) {
    return res.status(403).json({ error: "Not authorized to send messages in this conversation" });
  }

  const id = uuidv4();
  db.prepare("INSERT INTO messages (id, channel_id, sender_id, content) VALUES (?, ?, ?, ?)")
    .run(id, channel.id, req.user.id, content.trim());

  const message = db.prepare(`
    SELECT m.*, u.first_name || ' ' || substr(u.last_name, 1, 1) AS sender_name
    FROM messages m
    JOIN users u ON m.sender_id = u.id
    WHERE m.id = ?
  `).get(id);

  res.status(201).json({ message });
});

// Close (delete) a conversation after completion.
// This is used so "Mark complete" doesn't kick users out mid-chat; the chat is deleted once they leave.
router.post("/channels/:channelId/close", requireAuth, (req, res) => {
  const channel = db.prepare("SELECT * FROM message_channels WHERE id = ?").get(req.params.channelId);
  if (!channel) return res.status(404).json({ error: "Channel not found" });
  if (channel.user1_id !== req.user.id && channel.user2_id !== req.user.id) {
    return res.status(403).json({ error: "Not authorized" });
  }
  if (!channel.transaction_id) {
    return res.status(400).json({ error: "This conversation cannot be closed" });
  }

  const txn = db.prepare("SELECT status FROM transactions WHERE id = ?").get(channel.transaction_id);
  if (!txn) return res.status(404).json({ error: "Transaction not found" });
  if (txn.status !== "completed") {
    return res.status(400).json({ error: "Conversation can only be closed after completion" });
  }

  db.transaction(() => {
    closeMessageChannelsByIds(db, [channel.id]);
  })();

  res.json({ ok: true });
});

// Unread channel count for Navbar/Messages header. Same for sender and recipient:
// count channels where the other person has unread messages or I marked the channel unread.
router.get("/unread", requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT m.channel_id, COUNT(*) AS count
    FROM messages m
    JOIN message_channels mc ON m.channel_id = mc.id
    WHERE (mc.user1_id = ? OR mc.user2_id = ?)
      AND m.sender_id != ?
      AND m.read = 0
    GROUP BY m.channel_id
  `).all(req.user.id, req.user.id, req.user.id);

  const hidden = db.prepare("SELECT channel_id FROM channel_unread_hidden WHERE user_id = ?")
    .all(req.user.id);
  const hiddenSet = new Set((hidden || []).map((r) => r.channel_id));
  const rowChannelIds = new Set((rows || []).map((r) => r.channel_id));

  let total = 0;
  let channelCount = rows.length;
  for (const row of rows) {
    if (!hiddenSet.has(row.channel_id)) {
      total += row.count;
    }
  }
  for (const h of hidden || []) {
    if (!rowChannelIds.has(h.channel_id)) channelCount += 1;
  }

  res.json({ unreadCount: total, unreadChannelCount: channelCount });
});

// Mark all messages in a channel as read (for current user — marks the other participant's messages as read).
// Works the same for sender and recipient.
router.post("/channels/:channelId/read", requireAuth, (req, res) => {
  const channel = db.prepare("SELECT * FROM message_channels WHERE id = ?").get(req.params.channelId);
  if (!channel) return res.status(404).json({ error: "Channel not found" });
  if (channel.user1_id !== req.user.id && channel.user2_id !== req.user.id) {
    return res.status(403).json({ error: "Not authorized" });
  }
  db.prepare(`
    UPDATE messages SET read = 1, read_at = COALESCE(read_at, datetime('now'))
    WHERE channel_id = ? AND sender_id != ?
  `).run(req.params.channelId, req.user.id);
  db.prepare("DELETE FROM channel_unread_hidden WHERE channel_id = ? AND user_id = ?")
    .run(req.params.channelId, req.user.id);
  res.json({ ok: true });
});

// Mark as unread: set read=0 on the other participant's messages; record that this user marked unread.
// Same for sender and recipient; both can mark a channel unread and see the red tab / count.
router.post("/channels/:channelId/unread", requireAuth, (req, res) => {
  const channel = db.prepare("SELECT * FROM message_channels WHERE id = ?").get(req.params.channelId);
  if (!channel) return res.status(404).json({ error: "Channel not found" });
  if (channel.user1_id !== req.user.id && channel.user2_id !== req.user.id) {
    return res.status(403).json({ error: "Not authorized" });
  }
  db.prepare("UPDATE messages SET read = 0 WHERE channel_id = ? AND sender_id != ?")
    .run(req.params.channelId, req.user.id);
  db.prepare("INSERT OR REPLACE INTO channel_unread_hidden (channel_id, user_id) VALUES (?, ?)")
    .run(req.params.channelId, req.user.id);
  res.json({ ok: true });
});

module.exports = router;
