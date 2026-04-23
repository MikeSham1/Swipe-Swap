const express = require("express");
const { scrapeMenus } = require("../utils/menuScraper");

const router = express.Router();

router.get(["/", ""], async (req, res) => {
  try {
    const forceRefresh = req.query?.refresh === "1" || req.query?.refresh === "true";
    const data = await scrapeMenus({ forceRefresh });
    res.json(data);
  } catch (err) {
    console.error("Menu scrape error:", err);
    res.status(500).json({
      error: "Failed to load menus",
      message: err.message,
    });
  }
});

module.exports = router;
