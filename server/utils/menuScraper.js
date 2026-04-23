/**
 * Scrapes UCLA dining menus from two sources:
 *   1. menus-at-a-glance — gives meal-period breakdowns for main halls
 *   2. Individual hall pages — gives section/station-based items for all halls
 *
 * Returns food items only (no times/timestamps).
 * Filters to only show daily-changing items from key kitchen stations.
 */

const cheerio = require("cheerio");

const MENUS_URL = "https://dining.ucla.edu/menus-at-a-glance/";
const CACHE_MS = 60 * 60 * 1000;

let cached = null;
let cacheTime = 0;

const FETCH_OPTS = {
  headers: {
    "User-Agent":
      "Mozilla/5.0 (compatible; BruinSwipeSwap/1.0; +https://github.com/ucla-swipe-swap)",
  },
};

const ALL_HALLS = [
  { name: "De Neve Dining", url: "https://dining.ucla.edu/de-neve-dining/" },
  { name: "Bruin Plate", url: "https://dining.ucla.edu/bruin-plate/" },
  { name: "Epicuria at Covel", url: "https://dining.ucla.edu/epicuria-at-covel/" },
  { name: "Epicuria at Ackerman", url: "https://dining.ucla.edu/epicuria-at-ackerman/" },
  { name: "Feast at Rieber", url: "https://dining.ucla.edu/spice-kitchen/" },
  { name: "Bruin Café", url: "https://dining.ucla.edu/bruin-cafe/" },
  { name: "Café 1919", url: "https://dining.ucla.edu/cafe-1919/" },
  { name: "Rendezvous", url: "https://dining.ucla.edu/rendezvous/" },
  { name: "The Study at Hedrick", url: "https://dining.ucla.edu/the-study-at-hedrick/" },
];

/**
 * Station/section filters per hall. Only items from these stations are included.
 * Matching is case-insensitive substring — e.g. "front burner" matches
 * "The Front Burner" on the website.
 * Halls not listed here keep ALL their sections unfiltered.
 */
const HALL_STATION_FILTERS = {
  "De Neve Dining": [
    "front burner",
    "the kitchen",
    "pizzeria",
    "the grill",
    "harvest kitchen",
    "seasonal sides",
    "sweet stop",
  ],
  "Bruin Plate": [
    "freshly bowled",
    "harvest",
    "farmstand",
    "stone fired",
    "simply grilled",
    "beverage special",
  ],
  "Epicuria at Covel": [
    "capri",
    "psistaris",
    "alimenti",
    "dolce",
  ],
  "Feast at Rieber": [
    "stone oven",
    "spice kitchen",
    "iron grill",
  ],
  "Bruin Café": [
    "breakfast special",
    "daily special",
  ],
  "Rendezvous": [
    "daily lunch special",
    "asian daily special",
  ],
};

function cleanText(value) {
  return String(value || "")
    .replace(/®/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function stationMatchesFilter(stationName, filters) {
  if (!filters) return true;
  const lower = cleanText(stationName).toLowerCase();
  return filters.some((f) => lower.includes(f));
}

const SKIP_SECTIONS = new Set([
  "icon legend",
  "mobile ordering",
  "location & contact information",
  "today's dining hours",
  "nutrition icon symbols",
  "all day",
  "study space with snacks",
  "comfortable, casual dining.",
  "comfortable, casual dining",
  "have you tried the gelato?",
  "have you tried the gelato",
  "food to-go",
  "food to go",
]);

function shouldSkipSection(name) {
  const lower = (name || "").toLowerCase();
  if (SKIP_SECTIONS.has(lower)) return true;
  if (lower.startsWith("today,") || lower.startsWith("today ")) return true;
  if (lower.includes("calculate nutrition")) return true;
  if (lower.includes("icon legend")) return true;
  if (lower.includes("hours")) return true;
  return false;
}

/* ─── menus-at-a-glance: meal-period items filtered by station ─── */

function normalizeMealPeriod(text) {
  const t = (text || "").toLowerCase();
  if (t.includes("extended") && t.includes("dinner")) return "extendedDinner";
  if (t.includes("breakfast")) return "breakfast";
  if (t.includes("lunch")) return "lunch";
  if (t.includes("dinner")) return "dinner";
  return null;
}

function scrapeGlanceHtml(html) {
  const $ = cheerio.load(html);
  const dateMatch =
    html.match(/Menu for (\w+ \d{1,2}, \d{4})/i) ||
    html.match(/(\w+ \d{1,2}, \d{4})/);
  const date = dateMatch ? dateMatch[1] : null;

  let currentMeal = null;
  let currentLocation = null;
  let currentStation = null;
  const locationMap = new Map();

  function ensureLocation(name) {
    if (!locationMap.has(name)) {
      locationMap.set(name, {
        breakfast: [],
        lunch: [],
        dinner: [],
        extendedDinner: [],
      });
    }
  }

  function getOrCreateStation(locName, mealKey, stationName) {
    const loc = locationMap.get(locName);
    if (!loc?.[mealKey]) return null;
    let group = loc[mealKey].find((g) => g.station === stationName);
    if (!group) {
      group = { station: stationName, items: [] };
      loc[mealKey].push(group);
    }
    return group;
  }

  $("h2, h3, h4, a[href*='menu-item'], a[href*='recipe=']").each((_, el) => {
    const $el = $(el);
    const tag = el.tagName?.toLowerCase();
    const text = cleanText($el.text());

    if (tag === "h2") {
      const meal = normalizeMealPeriod(text);
      if (meal) currentMeal = meal;
      return;
    }

    if (tag === "h3") {
      const locName = cleanText(text.replace(/\[Detailed Menu\].*$/i, ""));
      if (locName) {
        currentLocation = locName;
        currentStation = null;
      }
      ensureLocation(currentLocation);
      return;
    }

    if (tag === "h4") {
      currentStation = text;
      return;
    }

    if (tag === "a" && currentLocation && currentMeal && currentStation) {
      const href = $el.attr("href") || "";
      if (href.includes("menu-item") || href.includes("recipe=")) {
        const filters = HALL_STATION_FILTERS[currentLocation];
        if (filters && !stationMatchesFilter(currentStation, filters)) {
          return;
        }

        const itemName = cleanText(text);
        if (itemName && itemName.length > 1) {
          const group = getOrCreateStation(
            currentLocation,
            currentMeal,
            currentStation
          );
          if (group && !group.items.includes(itemName)) {
            group.items.push(itemName);
          }
        }
      }
    }
  });

  return { date, locationMeals: locationMap };
}

/* ─── Individual hall page: section-based items, filtered by station ─── */

function scrapeHallHtml(html, hallName) {
  const $ = cheerio.load(html);
  const sections = [];
  let currentSection = null;
  let skipZone = false;

  const filters = HALL_STATION_FILTERS[hallName] || null;

  $("h2, h3").each((_, el) => {
    const tag = el.tagName.toLowerCase();
    const text = cleanText($(el).text());

    if (tag === "h2") {
      if (shouldSkipSection(text)) {
        currentSection = null;
        skipZone = true;
        return;
      }
      skipZone = false;

      if (filters && !stationMatchesFilter(text, filters)) {
        currentSection = null;
        skipZone = true;
        return;
      }

      currentSection = { name: text, items: [] };
      sections.push(currentSection);
      return;
    }

    if (tag === "h3" && currentSection && !skipZone) {
      const itemName = cleanText(text.replace(/See Meal Details/gi, ""));
      if (shouldSkipSection(itemName)) return;
      if (
        itemName &&
        itemName.length > 1 &&
        itemName.length < 200 &&
        !currentSection.items.includes(itemName)
      ) {
        currentSection.items.push(itemName);
      }
    }
  });

  return sections.filter((s) => s.items.length > 0);
}

async function fetchWithTimeout(url, timeoutMs = 10000) {
  const res = await fetch(url, {
    ...FETCH_OPTS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function scrapeMenus({ forceRefresh = false } = {}) {
  if (!forceRefresh && cached && Date.now() - cacheTime < CACHE_MS) {
    return cached;
  }

  const glancePromise = fetchWithTimeout(MENUS_URL).then(scrapeGlanceHtml);
  const hallPromises = ALL_HALLS.map((hall) =>
    fetchWithTimeout(hall.url)
      .then((html) => ({ hall, sections: scrapeHallHtml(html, hall.name) }))
      .catch(() => ({ hall, sections: [] }))
  );

  const [glanceResult, ...hallResults] = await Promise.allSettled([
    glancePromise,
    ...hallPromises,
  ]);

  const glanceData =
    glanceResult.status === "fulfilled"
      ? glanceResult.value
      : { date: null, locationMeals: new Map() };

  const locations = ALL_HALLS.map((hall, i) => {
    const hallData =
      hallResults[i]?.status === "fulfilled"
        ? hallResults[i].value
        : { sections: [] };
    const meals = glanceData.locationMeals.get(hall.name) || null;

    return {
      name: hall.name,
      url: hall.url,
      meals,
      sections: hallData.sections || [],
    };
  });

  const result = {
    date: glanceData.date,
    lastUpdated: new Date().toISOString(),
    locations,
  };

  cached = result;
  cacheTime = Date.now();
  return result;
}

module.exports = { scrapeMenus, CACHE_MS };
