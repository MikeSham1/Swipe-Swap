export function formatTime12(time24) {
  if (!time24) return "";
  const parts = String(time24).split(":");
  if (parts.length < 2) return String(time24);

  let h = Number(parts[0]);
  let m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return String(time24);

  // Treat any :59 timestamp (e.g., 09:59, 20:59, 23:59) as a semantic
  // "just-before" sentinel and display it as the next hour on the hour.
  // Examples:
  // - 09:59 → 10:00
  // - 20:59 → 9:00 PM
  // - 23:59 → 12:00 AM
  if (m === 59) {
    h = (h + 1) % 24;
    m = 0;
  }

  const period = h >= 12 ? "PM" : "AM";
  const hour12 = (h % 12) || 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
}

export function formatTimeRange12(startTime24, endTime24, separator = " - ") {
  const a = formatTime12(startTime24);
  const b = formatTime12(endTime24);
  if (!a && !b) return "";
  if (a && b) return `${a}${separator}${b}`;
  return a || b;
}

export function formatDateMDY(isoDate) {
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

