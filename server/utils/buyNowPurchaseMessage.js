const { v4: uuidv4 } = require("uuid");

function formatDollars(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return String(amount);
  if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function buildBuyNowPurchaseMessageContent(listing) {
  const qtyNum = Number(listing?.quantity ?? 1);
  const qty = Number.isFinite(qtyNum) ? qtyNum : (listing?.quantity ?? 1);
  const swipesLabel = `${qty} ${Number(qty) === 1 ? "swipe" : "swipes"}`;
  const hall = listing?.dining_hall || "";
  const priceStr = formatDollars(listing?.price);
  return `I would like to buy your listing for ${swipesLabel} at ${hall} for $${priceStr}/per swipe.`;
}

function insertBuyNowPurchaseMessage(db, channelId, listing, buyerUserId) {
  if (!db || !channelId || !listing || !buyerUserId) return;

  const content = buildBuyNowPurchaseMessageContent(listing);

  const already = db.prepare(`
    SELECT 1
    FROM messages
    WHERE channel_id = ?
      AND sender_id = ?
      AND content = ?
    LIMIT 1
  `).get(channelId, buyerUserId, content);
  if (already) return;

  // Allowlist this exact reserved message so the DB trigger permits it.
  db.prepare(`
    INSERT OR IGNORE INTO reserved_message_allowlist (channel_id, sender_id, content)
    VALUES (?, ?, ?)
  `).run(channelId, buyerUserId, content);

  const msgId = uuidv4();
  db.prepare(`
    INSERT INTO messages (id, channel_id, sender_id, content)
    VALUES (?, ?, ?, ?)
  `).run(msgId, channelId, buyerUserId, content);
}

module.exports = { insertBuyNowPurchaseMessage };

