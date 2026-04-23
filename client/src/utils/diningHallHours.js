import data from "@shared/diningHallHours.json";

export const DINING_HALL_OPTIONS = data.options;
const NORMALIZE = data.normalize || {};
// Day-of-week open rules (0=Sun ... 6=Sat). Omitted means "open all days".
const OPEN_DAYS = data.openDays || {};

function isoToDow(isoDate) {
  if (!isoDate) return null;
  const d = new Date(`${isoDate}T00:00:00`);
  const dow = d.getDay();
  return Number.isNaN(dow) ? null : dow;
}

function normalizeDiningHallName(diningHall) {
  if (!diningHall) return "";
  return NORMALIZE[diningHall] || diningHall;
}

export function isDiningHallOpenOnDate(diningHall, isoDate) {
  const canonical = normalizeDiningHallName(diningHall);
  if (!canonical || !isoDate) return true;
  const rule = OPEN_DAYS[canonical];
  if (!rule) return true;
  const dow = isoToDow(isoDate);
  if (dow == null) return true;
  return rule.includes(dow);
}

// Period keys used in the app:
// - breakfast, lunch, dinner, latenight (maps to "Extended Dinner")
// Hours are the same every day of the week. Backend uses :59 as the
// internal end-of-period sentinel; the UI formatter rounds these up
// to the next :00 so times always appear on the hour.
const HOURS = {
  ...(data.hours || {}),
};

export function getDiningHallHours(diningHall, mealPeriod) {
  if (!diningHall || !mealPeriod) return null;
  const canonical = normalizeDiningHallName(diningHall);
  const hall = HOURS[canonical];
  if (!hall) return null;
  return hall[mealPeriod] || null;
}

export function getMealPeriodAvailability(diningHall) {
  const canonical = normalizeDiningHallName(diningHall);
  const hall = HOURS[canonical];
  if (!hall) return null;
  return {
    breakfast: !!hall.breakfast,
    lunch: !!hall.lunch,
    dinner: !!hall.dinner,
    latenight: !!hall.latenight,
  };
}

function timeToMinutes(value) {
  if (!value) return null;
  const [h, m] = String(value).split(":").map(Number);
  if ([h, m].some((n) => Number.isNaN(n))) return null;
  return h * 60 + m;
}

function minutesToTime(mins) {
  if (mins == null) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// Returns the earliest open and latest close for a meal period across all halls.
// Useful when a meal period is selected but the user hasn't picked a hall yet.
export function getMealPeriodBounds(mealPeriod) {
  if (!mealPeriod) return null;
  let minOpen = null;
  let maxClose = null;

  for (const hall of Object.values(HOURS)) {
    const range = hall?.[mealPeriod] || null;
    if (!range) continue;
    const [open, close] = range;
    const openM = timeToMinutes(open);
    const closeM = timeToMinutes(close);
    if (openM == null || closeM == null) continue;
    minOpen = minOpen == null ? openM : Math.min(minOpen, openM);
    maxClose = maxClose == null ? closeM : Math.max(maxClose, closeM);
  }

  if (minOpen == null || maxClose == null) return null;
  return [minutesToTime(minOpen), minutesToTime(maxClose)];
}

