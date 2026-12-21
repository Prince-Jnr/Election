# SEMS Demo Version

This folder contains a simplified demo version of the SEMS web application.

## What's Different

This demo version has been modified for easy demonstration:

1. **No Authentication** - Removed login requirements
2. **Mock Backend** - Lightweight Node.js server instead of full Express API
3. **Simplified UI** - Cleaner interface focused on simulation
4. **Collapsible Menu** - Expandable sidebar navigation (open by default)

## Files Added for Demo

- `mock-server.js` - Lightweight API server for demo (runs on port 4000)
- `start-demo.sh` - One-command startup script
- `README.demo.md` - This file

## Quick Start

```bash
./start-demo.sh
```

Then open http://localhost:3000

## What Works

- ✅ Dashboard with live simulation
- ✅ Collapsible sidebar navigation
- ✅ Election results visualization
- ✅ Charts and graphs (donut, line, bar)
- ✅ Party tally display
- ✅ KPI cards
- ✅ Recent submissions table
- ✅ Field status overview

## What's Simulated

- Election data (automatically generated)
- Results counters (auto-incrementing)
- Party vote tallies
- Polling unit data
- Agent activity feed
- Submission statistics

## Architecture

```
┌─────────────────┐
│   Browser       │
│  localhost:3000 │
└────────┬────────┘
         │
         │ HTTP requests
         │
┌────────▼────────┐
│   Next.js Web   │
│   (Frontend)    │
│   - React UI    │
│   - Simulation  │
└────────┬────────┘
         │
         │ API calls
         │
┌────────▼────────┐
│  mock-server.js │
│    (Backend)    │
│  localhost:4000 │
│  - JSON data    │
│  - No database  │
└─────────────────┘
```

## For Production

This is a demo. For production deployment with:
- Real authentication & authorization
- PostgreSQL + PostGIS database
- WebSocket real-time updates
- Mobile apps (Android & iOS)
- Background workers
- Full API security

See the main project README and DEV_SETUP.md in the project root.

## Need Help?

Check:
- `/home/killua/Election/QUICK_START.md` - Detailed startup guide
- `/home/killua/Election/CHANGES.md` - What was changed
- `/home/killua/Election/README.md` - Full project documentation
