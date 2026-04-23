const express = require("express");
const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");
const db = require("../db");
const { generateToken, requireAuth } = require("../middleware/auth");

const router = express.Router();

router.post("/register", (req, res) => {
  const { firstName, lastName, email, password, phone } = req.body;

  if (!firstName || !lastName || !email || !password) {
    return res.status(400).json({ error: "First name, last name, email, and password are required" });
  }

  if (!email.endsWith("@g.ucla.edu") && !email.endsWith("@ucla.edu")) {
    return res.status(400).json({ error: "Must use a UCLA email address" });
  }

  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    return res.status(409).json({ error: "An account with this email already exists" });
  }

  const id = uuidv4();
  const passwordHash = bcrypt.hashSync(password, 10);

  db.prepare(`
    INSERT INTO users (id, first_name, last_name, email, password_hash, phone)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, firstName, lastName, email, passwordHash, phone || null);

  const user = db.prepare("SELECT id, first_name, last_name, email, phone, rating, total_transactions, created_at FROM users WHERE id = ?").get(id);
  const token = generateToken(user);

  res.status(201).json({ user, token });
});

router.post("/login", (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const token = generateToken(user);
  const { password_hash, profile_image_url, ...safeUser } = user;

  res.json({ user: safeUser, token });
});

router.get("/me", requireAuth, (req, res) => {
  const user = db.prepare(
    "SELECT id, first_name, last_name, email, phone, rating, rating_count, total_transactions, created_at FROM users WHERE id = ?"
  ).get(req.user.id);

  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }

  res.json({ user });
});

module.exports = router;
