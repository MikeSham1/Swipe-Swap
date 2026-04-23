const { closeMessageChannelsForListingId, closeMessageChannelsForTransactionIds } = require("./closeMessageChannels");

function normalizeLegacyListingDates(db) {
  const legacyRows = db
    .prepare("SELECT id, date FROM listings WHERE date LIKE '%/%/%'")
    .all();

  if (!legacyRows.length) return;

  const updateStmt = db.prepare("UPDATE listings SET date = ? WHERE id = ?");

  for (const row of legacyRows) {
    const parts = String(row.date || "").split("/");
    if (parts.length !== 3) continue;
    const [mRaw, dRaw, yRaw] = parts;
    const m = Number(mRaw);
    const d = Number(dRaw);
    const y = Number(yRaw);
    if (!Number.isFinite(m) || !Number.isFinite(d) || !Number.isFinite(y)) continue;
    const iso = `${y.toString().padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    updateStmt.run(iso, row.id);
  }
}

function expireStaleListings(db) {
  // Normalize legacy date formats first so JS Date parsing is reliable.
  normalizeLegacyListingDates(db);

  const now = new Date();
  const activeListings = db
    .prepare("SELECT id, date, start_time, end_time, expires_at FROM listings WHERE status = 'active'")
    .all();

  const updateStmt = db.prepare("UPDATE listings SET status = 'expired' WHERE id = ?");
  const getPendingOffersStmt = db.prepare(`
    SELECT id
    FROM transactions
    WHERE listing_id = ?
      AND type = 'negotiated'
      AND status = 'pending'
  `);
  const cancelPendingOffersStmt = db.prepare(`
    UPDATE transactions
    SET status = 'cancelled'
    WHERE listing_id = ?
      AND type = 'negotiated'
      AND status = 'pending'
  `);

  for (const l of activeListings) {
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

    if (expired) {
      db.transaction(() => {
        updateStmt.run(l.id);

        // If the listing expires, close any negotiation threads and channels tied to it.
        const pendingOffers = getPendingOffersStmt.all(l.id);
        if (pendingOffers.length) {
          cancelPendingOffersStmt.run(l.id);
          closeMessageChannelsForTransactionIds(db, pendingOffers.map((t) => t.id));
        }
        closeMessageChannelsForListingId(db, l.id);
      })();
    }
  }
}

module.exports = { expireStaleListings };

