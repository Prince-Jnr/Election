#!/bin/bash

# Simple demo startup script
# Starts both mock backend and web frontend

echo "🚀 Starting SEMS Demo..."
echo ""

# Kill any existing processes on ports 3000 and 4000
echo "🧹 Cleaning up existing processes..."
lsof -ti:3000 | xargs kill -9 2>/dev/null || true
lsof -ti:4000 | xargs kill -9 2>/dev/null || true

echo ""
echo "🎭 Starting mock backend on port 4000..."
node mock-server.js > /tmp/sems-backend.log 2>&1 &
BACKEND_PID=$!

sleep 2

# Check if backend started
if ! curl -s http://localhost:4000/api/v1/health > /dev/null 2>&1; then
  echo "❌ Failed to start mock backend"
  kill $BACKEND_PID 2>/dev/null
  exit 1
fi

echo "✅ Mock backend running (PID: $BACKEND_PID)"
echo ""
echo "🌐 Starting web frontend on port 3000..."
npm run dev > /tmp/sems-frontend.log 2>&1 &
FRONTEND_PID=$!

echo "✅ Web frontend starting (PID: $FRONTEND_PID)"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "🎉 SEMS Demo is running!"
echo ""
echo "   Frontend: http://localhost:3000"
echo "   Backend:  http://localhost:4000"
echo ""
echo "   Frontend logs: tail -f /tmp/sems-frontend.log"
echo "   Backend logs:  tail -f /tmp/sems-backend.log"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "Press Ctrl+C to stop both servers..."
echo ""

# Wait for Ctrl+C
trap "echo ''; echo '🛑 Stopping servers...'; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; echo '✅ Stopped'; exit 0" INT

# Keep script running
wait
