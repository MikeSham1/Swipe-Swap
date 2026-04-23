#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "UCLA Swipe Swap - Dev runner"
echo "Root directory: $ROOT_DIR"
echo

cd "$ROOT_DIR"

if [ ! -d "$ROOT_DIR/server/node_modules" ]; then
  echo "Installing backend dependencies..."
  (cd "$ROOT_DIR/server" && npm install)
  echo "Backend dependencies installed."
  echo
fi

if [ ! -d "$ROOT_DIR/client/node_modules" ]; then
  echo "Installing frontend dependencies..."
  (cd "$ROOT_DIR/client" && npm install)
  echo "Frontend dependencies installed."
  echo
fi

cleanup() {
  echo
  echo "Shutting down dev servers..."
  if [ -n "${SERVER_PID-}" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
    kill "$SERVER_PID" 2>/dev/null || true
  fi
  if [ -n "${CLIENT_PID-}" ] && kill -0 "$CLIENT_PID" 2>/dev/null; then
    kill "$CLIENT_PID" 2>/dev/null || true
  fi
}

trap cleanup INT TERM

echo "Starting backend (Express)..."
(cd "$ROOT_DIR/server" && npm start) &
SERVER_PID=$!

echo "Starting frontend (Vite)..."
(cd "$ROOT_DIR/client" && npm run dev -- --port 5173) &
CLIENT_PID=$!

echo
echo "Backend:     http://localhost:3001"
echo "Frontend:    (see Vite output; defaults to http://localhost:5173)"
echo
echo "Press Ctrl+C to stop."
echo

wait "$SERVER_PID" "$CLIENT_PID"

