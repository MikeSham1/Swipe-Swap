const { v4: uuidv4 } = require("uuid");

const SYSTEM_USER_ID = "system";

function formatTime12(time24) {
  if (!time24) return "";
  const parts = String(time24).split(":");
  if (parts.length < 2) return String(time24);

  let h = Number(parts[0]);
  let m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return String(time24);

  // Treat any :59 timestamp (e.g., 09:59, 20:59, 23:59) as a semantic
  // "just-before" sentinel and display it as the next hour on the hour.
  if (m === 59) {
    h = (h + 1) % 24;
    m = 0;
  }

  const period = h >= 12 ? "PM" : "AM";
  const hour12 = (h % 12) || 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
}

function formatTimeRange12(startTime24, endTime24, separator = " – ") {
  const a = formatTime12(startTime24);
  const b = formatTime12(endTime24);
  if (!a && !b) return "";
  if (a && b) return `${a}${separator}${b}`;
  return a || b;
}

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

/**
 * Insert a system "meetup details" banner message when a channel is created.
 * The message has read=0 so both users see the channel as unread.
 * @param {object} db - Database instance
 * @param {string} channelId - Message channel id
 * @param {{ dining_hall: string, date: string, start_time: string, end_time: string }} listing - Listing or request details
 */
function insertMeetupBannerMessage(db, channelId, listing) {
  if (!listing || !listing.dining_hall || !listing.date || !listing.start_time || !listing.end_time) {
    return;
  }
  const dateStr = formatDateMDY(listing.date);
  const timeStr = formatTimeRange12(listing.start_time, listing.end_time);
  const content = `Meet at ${listing.dining_hall} · ${dateStr} · ${timeStr}`;
  const msgId = uuidv4();
  db.prepare(`
    INSERT INTO messages (id, channel_id, sender_id, content)
    VALUES (?, ?, ?, ?)
  `).run(msgId, channelId, SYSTEM_USER_ID, content);
}

module.exports = { insertMeetupBannerMessage };
