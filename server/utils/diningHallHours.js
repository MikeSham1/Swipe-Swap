const data = require("../../shared/diningHallHours.json");

const NORMALIZE = data.normalize || {};

// Day-of-week open rules (0=Sun ... 6=Sat). Omitted means "open all days".
const OPEN_DAYS = data.openDays || {};

const HOURS = data.hours || {};

function getDiningHallHours(diningHall, mealPeriod) {
  if (!diningHall || !mealPeriod) return null;
  const canonical = NORMALIZE[diningHall] || diningHall;
  const hall = HOURS[canonical];
  if (!hall) return null;
  return hall[mealPeriod] || null;
}

function normalizeDiningHallName(diningHall) {
  if (!diningHall) return null;
  return NORMALIZE[diningHall] || diningHall;
}

function isDiningHallOpenOnDate(diningHall, isoDate) {
  const canonical = normalizeDiningHallName(diningHall);
  if (!canonical || !isoDate) return true;
  const rule = OPEN_DAYS[canonical];
  if (!rule) return true;
  const d = new Date(`${isoDate}T00:00:00`);
  const dow = d.getDay();
  if (Number.isNaN(dow)) return true;
  return rule.includes(dow);
}

module.exports = { getDiningHallHours, normalizeDiningHallName, isDiningHallOpenOnDate };

