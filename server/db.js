const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(path.join(__dirname, "swipeswap.db"));

db.pragma("journal_mode = WAL");
// Prefer maximum durability (at the cost of a bit of write throughput).
db.pragma("synchronous = FULL");
// Wait briefly instead of failing immediately on lock contention.
db.pragma("busy_timeout = 5000");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    phone TEXT,
    rating REAL DEFAULT 0,
    rating_count INTEGER DEFAULT 0,
    total_transactions INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS listings (
    id TEXT PRIMARY KEY,
    seller_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('buy-now', 'auction')),
    dining_hall TEXT NOT NULL,
    date TEXT NOT NULL,
    meal_period TEXT,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    price REAL,
    current_bid REAL,
    reserve_price REAL,
    quantity INTEGER DEFAULT 1,
    description TEXT,
    payment_methods TEXT,
    status TEXT DEFAULT 'active' CHECK(status IN ('active', 'sold', 'expired', 'cancelled')),
    created_at TEXT DEFAULT (datetime('now')),
    expires_at TEXT,
    FOREIGN KEY (seller_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS bids (
    id TEXT PRIMARY KEY,
    listing_id TEXT NOT NULL,
    bidder_id TEXT NOT NULL,
    amount REAL NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    FOREIGN KEY (bidder_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    listing_id TEXT NOT NULL,
    buyer_id TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    amount REAL NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('buy-now', 'auction', 'negotiated')),
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'completed', 'cancelled', 'disputed')),
    meetup_location_lat REAL,
    meetup_location_lng REAL,
    meetup_description TEXT,
    location_expires_at TEXT,
    payment_method TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    completed_at TEXT,
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    FOREIGN KEY (buyer_id) REFERENCES users(id),
    FOREIGN KEY (seller_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    channel_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    content TEXT NOT NULL,
    read INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (sender_id) REFERENCES users(id)
  );

  -- One-time allowlist tokens for reserved automated message formats.
  -- Used to enforce "nobody can send this format" at the DB layer, while still
  -- letting the server insert the automated auction-winner message.
  CREATE TABLE IF NOT EXISTS reserved_message_allowlist (
    channel_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (channel_id, sender_id, content)
  );

  CREATE TABLE IF NOT EXISTS message_channels (
    id TEXT PRIMARY KEY,
    transaction_id TEXT,
    listing_id TEXT,
    user1_id TEXT NOT NULL,
    user2_id TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (transaction_id) REFERENCES transactions(id),
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    FOREIGN KEY (user1_id) REFERENCES users(id),
    FOREIGN KEY (user2_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY,
    requester_id TEXT NOT NULL,
    dining_hall TEXT NOT NULL,
    requested_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    meal_period TEXT,
    max_price REAL,
    description TEXT,
    status TEXT DEFAULT 'open' CHECK(status IN ('open', 'fulfilled', 'expired', 'cancelled')),
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (requester_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS ratings (
    id TEXT PRIMARY KEY,
    transaction_id TEXT NOT NULL,
    from_user_id TEXT NOT NULL,
    to_user_id TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
    comment TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (transaction_id) REFERENCES transactions(id),
    FOREIGN KEY (from_user_id) REFERENCES users(id),
    FOREIGN KEY (to_user_id) REFERENCES users(id),
    UNIQUE(transaction_id, from_user_id)
  );

  CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);
  CREATE INDEX IF NOT EXISTS idx_listings_dining_hall ON listings(dining_hall);
  CREATE INDEX IF NOT EXISTS idx_listings_date ON listings(date);
  CREATE INDEX IF NOT EXISTS idx_listings_type ON listings(type);
  CREATE INDEX IF NOT EXISTS idx_bids_listing ON bids(listing_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_buyer ON transactions(buyer_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_seller ON transactions(seller_id);
  CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages(channel_id);
  CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
  CREATE INDEX IF NOT EXISTS idx_ratings_to_user ON ratings(to_user_id);
`);

// Enforce that the auction-winner template cannot be inserted unless allowlisted.
// (SQLite doesn't have built-in regex, so we match the fixed phrase via LIKE.)
db.exec(`
  CREATE TRIGGER IF NOT EXISTS trg_block_reserved_auction_winner_message
  BEFORE INSERT ON messages
  WHEN
    NEW.content LIKE 'I won the auction for % swipes at $%/per swipe for %/%/% date.'
    AND NOT EXISTS (
      SELECT 1
      FROM reserved_message_allowlist a
      WHERE a.channel_id = NEW.channel_id
        AND a.sender_id = NEW.sender_id
        AND a.content = NEW.content
    )
  BEGIN
    SELECT RAISE(ABORT, 'reserved message format');
  END;
`);

// Enforce that the buy-now auto-intro template cannot be inserted unless allowlisted.
db.exec(`
  CREATE TRIGGER IF NOT EXISTS trg_block_reserved_buy_now_purchase_message
  BEFORE INSERT ON messages
  WHEN
    NEW.content LIKE 'I would like to buy your listing for % swipe% at % for $%/per swipe.'
    AND NOT EXISTS (
      SELECT 1
      FROM reserved_message_allowlist a
      WHERE a.channel_id = NEW.channel_id
        AND a.sender_id = NEW.sender_id
        AND a.content = NEW.content
    )
  BEGIN
    SELECT RAISE(ABORT, 'reserved message format');
  END;
`);

// Consume allowlist tokens once used.
db.exec(`
  CREATE TRIGGER IF NOT EXISTS trg_consume_reserved_message_allowlist
  AFTER INSERT ON messages
  BEGIN
    DELETE FROM reserved_message_allowlist
    WHERE channel_id = NEW.channel_id
      AND sender_id = NEW.sender_id
      AND content = NEW.content;
  END;
`);

  db.exec(`
  CREATE TABLE IF NOT EXISTS rate_reminders (
    transaction_id TEXT PRIMARY KEY,
    sent_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (transaction_id) REFERENCES transactions(id)
  );
  CREATE INDEX IF NOT EXISTS idx_rate_reminders_txn ON rate_reminders(transaction_id);

  -- Two-party handshake for marking a transaction as completed.
  -- Each user (buyer/seller) must confirm completion before the transaction flips to 'completed'.
  CREATE TABLE IF NOT EXISTS transaction_completion_confirmations (
    transaction_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    confirmed_at TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (transaction_id, user_id),
    FOREIGN KEY (transaction_id) REFERENCES transactions(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
  CREATE INDEX IF NOT EXISTS idx_txn_completion_confirmations_txn ON transaction_completion_confirmations(transaction_id);

  INSERT OR IGNORE INTO users (id, first_name, last_name, email, password_hash)
  VALUES ('system', 'Swipe Swap', '', 'system@swipeswap.local', 'nologin');
`);

  try {
    db.exec("ALTER TABLE messages ADD COLUMN read_at TEXT");
  } catch (e) {
    if (!/duplicate column name/i.test(e.message)) throw e;
  }

  db.exec(`
  CREATE TABLE IF NOT EXISTS channel_unread_hidden (
    channel_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    PRIMARY KEY (channel_id, user_id),
    FOREIGN KEY (channel_id) REFERENCES message_channels(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
  `);

module.exports = db;
