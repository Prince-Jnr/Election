# Quick Start Guide - SEMS Demo

This is a simplified demo version of SEMS (Secure Election Monitoring System) with:
- ✅ **No authentication required**
- ✅ **Mock backend** (no database setup needed)
- ✅ **Collapsible sidebar** (open by default)
- ✅ **Simplified UI** focused on simulation mode
- ✅ **Easy one-command startup**

## Prerequisites

- Node.js >= 22
- npm (comes with Node.js)

## Quick Start (Easiest Method)

```bash
cd /home/killua/Election/apps/web
./start-demo.sh
```

This will:
1. Start the mock backend on port 4000
2. Start the web frontend on port 3000
3. Open automatically in your browser (if supported)

**Access the app at:** http://localhost:3000

Press `Ctrl+C` to stop both servers.

## Manual Start (If script doesn't work)

**Terminal 1 - Start Mock Backend:**
```bash
cd /home/killua/Election/apps/web
node mock-server.js
```

**Terminal 2 - Start Web Frontend:**
```bash
cd /home/killua/Election/apps/web
npm run dev
```

Then open http://localhost:3000 in your browser.

## What You'll See

1. **No Login Required** - App loads directly to the dashboard
2. **Expandable Sidebar** - Menu is open by default showing all options
   - Click the toggle button to collapse it to icons only
3. **Simulation Dashboard** - Live election results simulation
   - Results counter increases automatically
   - Charts and visualizations update in real-time
   - Party tallies with vote counts
4. **Clean, Simple Interface** - No complex controls, just the data you need

## Key Features for Demo

### Navigation
- **Sidebar**: Collapsible menu (open by default)
  - Command center (main dashboard)
  - Elections
  - Results
  - Verification
  - Incidents
  - PU Agents
  - SMS Simulator
  - And more...

### Dashboard Components
1. **KPI Cards** - Key metrics at a glance
2. **Party Tally Chart** - Vote distribution visualization
3. **Submission Status** - Donut chart showing verification progress
4. **Hourly Results** - Line chart of results received per hour
5. **Daily Verification** - Bar chart of verified results per day
6. **Recent Submissions** - Table of latest polling unit results
7. **Field Overview** - Polling unit agent statistics
8. **Live Feed** - Real-time activity stream

## Simulation Mode

The dashboard runs in **simulation mode** by default:
- Automatically generates realistic data
- Results counter increases every 1.6 seconds
- Simulates ~2,500 polling units reporting
- Shows party tallies, vote counts, and percentages
- All data is illustrative and not from real elections

## Mock Backend Endpoints

The mock server provides these endpoints:

- `GET /api/v1/health` - Health check
- `GET /api/v1/elections` - List of elections
- `GET /api/v1/parties` - Political parties
- `GET /api/v1/analytics/dashboard` - Dashboard data
- `POST /api/v1/auth/login` - Mock login (always succeeds)
- `GET /api/v1/auth/me` - Current user info

## Troubleshooting

### Port Already in Use
```bash
# Kill processes on port 3000 or 4000
lsof -ti:3000 | xargs kill -9
lsof -ti:4000 | xargs kill -9
```

### Frontend Won't Start
```bash
cd /home/killua/Election/apps/web
rm -rf .next
npm run dev
```

### Backend Connection Error
Make sure the mock backend is running:
```bash
curl http://localhost:4000/api/v1/health
```
You should see: `{"ok":true,"data":{"status":"ok","mode":"mock"}}`

## For Full Production Setup

This is a demo version. For the full production setup with:
- Real authentication
- PostgreSQL database
- WebSocket real-time updates  
- Mobile apps (Android/iOS)
- Background workers

See the main `README.md` and `DEV_SETUP.md` files in the project root.

## Changes Made for Demo

See `CHANGES.md` for detailed list of modifications:
- Removed authentication gates
- Added collapsible sidebar
- Simplified UI styling
- Created mock backend server
- Set simulation as default mode
