const express = require("express");
const cors = require("cors");
const path = require("path");

require("./db");

const app = express();
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/auth", require("./routes/auth"));
app.use("/api/listings", require("./routes/listings"));
app.use("/api/bids", require("./routes/bids"));
app.use("/api/transactions", require("./routes/transactions"));
app.use("/api/messages", require("./routes/messages"));
app.use("/api/requests", require("./routes/requests"));
app.use("/api/locations", require("./routes/locations"));
app.use("/api/ratings", require("./routes/ratings"));
app.use("/api/menus", require("./routes/menus"));

app.get("/api/health", (req, res) => {
  res.json({ ok: true, status: "Backend is running" });
});

// Serve React build in production
const clientDist = path.join(__dirname, "..", "client", "dist");
app.use(express.static(clientDist));
app.get("*path", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(clientDist, "index.html"));
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: "Internal server error" });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
