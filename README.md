**Background**

UCLA students often end up with unused meal swipes. The goal of this app is to make it easy to list a swipe for a specific dining hall and time window, and just as easy for someone else to find it, buy it, or bid on it. When a transaction starts, the app opens a conversation channel so both people can coordinate the handoff. This repository contains a full stack project called Bruin Swipe Swap (UCLA Swipe Swap). It is a web app for UCLA students to buy and sell meal swipes using Buy Now listings, Auctions, and a messages flow to coordinate meetups after a transaction starts. If you are working on the codebase, the stack is React (Vite) on the frontend, Express on the backend, and SQLite via better-sqlite3.


**Install Prerequisites**

1. Node.js and npm (recommended current LTS)

**Install Dependencies**

1. You can run the one command script and it will install dependencies for you, or install manually.

**Manual Install**

```bash
cd server && npm install
cd ../client && npm install
```

**Usage**

**Run everything (recommended)**

```bash
npm run bruin-swipe
```

**What it does**

1. Runs `bash ./run-bruin-swipe.sh`
2. Installs server dependencies if missing
3. Installs client dependencies if missing
4. Starts backend (server) and frontend (client) at the same time

**Where it runs locally**

1. Frontend: `http://localhost:5173`
2. Backend: `http://localhost:3001`
3. Health check: `GET http://localhost:3001/api/health`

**Run separately**

**Backend**

```bash
cd server
npm start
```

**Frontend**

```bash
cd client
npm run dev
```

**Environment variables**

**Backend (server)**

1. `PORT` is the API port, default `3001`
2. `JWT_SECRET` is the JWT signing secret (set this for real deployments)

**Frontend (client)**

1. `VITE_API_BASE` is the API base URL, default `"/api"`

**API overview**

The backend routes live in `server/routes`. Base URL in local dev is `http://localhost:3001`.

**Auth routes**

1. `POST /api/auth/register` returns user and token
2. `POST /api/auth/login` returns user and token
3. `GET /api/auth/me` requires JWT

**Listings routes**

1. `GET /api/listings`
2. `GET /api/listings/user/mine` requires JWT
3. `GET /api/listings/:id`
4. `POST /api/listings` requires JWT
5. `PUT /api/listings/:id` is owner only
6. `DELETE /api/listings/:id` is owner only

**Bid routes**

1. `GET /api/bids/listing/:listingId`
2. `POST /api/bids/listing/:listingId` requires JWT
3. `POST /api/bids/listing/:listingId/accept` is seller only
4. `GET /api/bids/mine` requires JWT

**Message routes**

1. `GET /api/messages/channels` requires JWT
2. `GET /api/messages/channels/:channelId` requires JWT
3. `POST /api/messages/channels/:channelId` requires JWT
4. `GET /api/messages/unread` requires JWT
5. `POST /api/messages/channels/:channelId/read` requires JWT
6. `POST /api/messages/channels/:channelId/unread` requires JWT
7. `POST /api/messages/channels/:channelId/close` requires JWT

**Database**

1. SQLite file is `server/swipeswap.db`
2. Schema is initialized in `server/db.js` on server start

**Maintainers**

UCLA Swipe Swap team (this repository)

**Contributing**

Feel free to dive in. If you make changes, keep backend work in `server` and frontend work in `client`.
