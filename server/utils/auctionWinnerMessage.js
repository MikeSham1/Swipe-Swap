const { v4: uuidv4 } = require("uuid");

function formatDateMDY(isoDate) {
  if (!isoDate) return "";
  const parts = String(isoDate).split("-");
  if (parts.length < 3) return String(isoDate);
  const [y, m, d] = parts;
  const month = Number(m);
  const day = Number(d);
  const year = Number(y);
  if (!Number.isFinite(month) || !Number.isFinite(day) || !Number.isFinite(year)) {
    return String(isoDate);
  }
  return `${month}/${day}/${year}`;
}

function formatDollars(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return String(amount);
  // If it's effectively an integer, keep it clean (e.g. 12 not 12.00).
  if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function buildAuctionWinnerMessageContent(listing, winningBidAmount) {
  const qty = Number(listing.quantity || 1);
  const dateStr = formatDateMDY(listing.date);
  const priceStr = formatDollars(winningBidAmount);
  return `I won the auction for ${Number.isFinite(qty) ? qty : listing.quantity} swipes at $${priceStr}/per swipe for ${dateStr} date.`;
}

// Users should never be able to impersonate the automated auction-winner message.
// Match the content template permissively (whitespace/number formatting) so bypasses are hard.
function isAuctionWinnerMessageContent(content) {
  if (typeof content !== "string") return false;
  const s = content.trim();
  const re = /^I won the auction for\s+\d+\s+swipes at\s+\$\d+(?:\.\d{1,2})?\/per swipe\s+for\s+\d{1,2}\/\d{1,2}\/\d{4}\s+date\.$/;
  return re.test(s);
}

/**
 * Insert a one-time "I won the auction..." message from winner -> seller.
 * Stored as a normal user message so it appears like a real message.
 */
function insertAuctionWinnerMessage(db, channelId, listing, winningBidAmount, winnerUserId) {
  if (!db || !channelId || !listing || !winnerUserId) return;

  const content = buildAuctionWinnerMessageContent(listing, winningBidAmount);

  const already = db.prepare(`
    SELECT 1
    FROM messages
    WHERE channel_id = ?
      AND sender_id = ?
      AND content = ?
    LIMIT 1
  `).get(channelId, winnerUserId, content);
  if (already) return;

  // Allowlist this exact reserved message so the DB trigger permits it.
  db.prepare(`
    INSERT OR IGNORE INTO reserved_message_allowlist (channel_id, sender_id, content)
    VALUES (?, ?, ?)
  `).run(channelId, winnerUserId, content);

  const msgId = uuidv4();
  db.prepare(`
    INSERT INTO messages (id, channel_id, sender_id, content)
    VALUES (?, ?, ?, ?)
  `).run(msgId, channelId, winnerUserId, content);
}

module.exports = {
  insertAuctionWinnerMessage,
  isAuctionWinnerMessageContent,
  buildAuctionWinnerMessageContent
};

