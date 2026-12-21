#!/usr/bin/env node

/**
 * Mock backend server for demo purposes
 * Returns simulation data without requiring full backend setup
 */

const http = require('http');
const url = require('url');

const PORT = 4000;

// Mock election data
const mockElections = [
  {
    id: 'mock-election-1',
    name: '2027 Presidential Election',
    slug: '2027-presidential',
    type: 'PRESIDENTIAL',
    status: 'ACTIVE',
    isPublished: true,
    electionDate: '2027-02-25',
    description: 'Presidential election simulation',
    createdAt: '2027-01-15T10:30:00Z',
    contests: [
      {
        id: 'mock-contest-1',
        title: 'Presidential Election',
        contestType: 'PRESIDENTIAL'
      }
    ]
  },
  {
    id: 'mock-election-2',
    name: '2027 Gubernatorial Election',
    slug: '2027-gubernatorial',
    type: 'GUBERNATORIAL',
    status: 'SCHEDULED',
    isPublished: true,
    electionDate: '2027-03-11',
    description: 'State governor elections',
    createdAt: '2027-01-10T09:00:00Z',
    contests: []
  }
];

const mockParties = [
  { id: '1', name: 'All Progressives Congress', abbreviation: 'APC', color: '#2E9B3E' },
  { id: '2', name: 'Peoples Democratic Party', abbreviation: 'PDP', color: '#E2A03F' },
  { id: '3', name: 'Labour Party', abbreviation: 'LP', color: '#D9822B' },
  { id: '4', name: 'New Nigeria Peoples Party', abbreviation: 'NNPP', color: '#C4504B' }
];

function sendJson(res, data, status = 200) {
  res.writeHead(status, { 
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify({ ok: true, data }));
}

function sendError(res, message, status = 500) {
  res.writeHead(status, { 
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify({ ok: false, error: { message } }));
}

const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const path = parsedUrl.pathname;

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(200, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end();
    return;
  }

  console.log(`${req.method} ${path}`);

  // Health check
  if (path === '/api/v1/health' || path === '/health') {
    return sendJson(res, { status: 'ok', mode: 'mock' });
  }

  // Elections list
  if (path === '/api/v1/elections' || path === '/api/v1/public/elections') {
    return sendJson(res, mockElections);
  }

  // Single election
  if (path.match(/\/api\/v1\/(public\/)?elections\/[^/]+$/)) {
    return sendJson(res, mockElections[0]);
  }

  // Parties
  if (path === '/api/v1/parties' || path === '/api/v1/public/parties') {
    return sendJson(res, mockParties);
  }

  // Dashboard analytics
  if (path === '/api/v1/analytics/dashboard') {
    return sendJson(res, {
      totalPollingUnits: 176846,
      reportingPollingUnits: 0,
      validatedSubmissions: 0,
      pendingSubmissions: 0,
      flaggedSubmissions: 0,
      failedSubmissions: 0,
      openIncidents: 0
    });
  }

  // Tally endpoint
  if (path.match(/\/api\/v1\/(public\/)?elections\/[^/]+\/contests\/[^/]+\/tally/)) {
    return sendJson(res, {
      reportingPollingUnits: 0,
      totalPollingUnits: 176846,
      parties: mockParties.map((p, i) => ({
        partyId: p.id,
        partyName: p.name,
        abbreviation: p.abbreviation,
        color: p.color,
        votes: 0
      }))
    });
  }

  // Control room (agent overview)
  if (path.match(/\/api\/v1\/elections\/[^/]+\/control-room/)) {
    return sendJson(res, {
      kpis: {
        pusWithAgent: 0,
        checkedIn: 0,
        openIncidents: 0,
        activePanicAlerts: 0
      },
      liveFeed: [],
      puStatuses: []
    });
  }

  // Auth endpoints - mock responses
  if (path === '/api/v1/auth/me') {
    return sendJson(res, {
      id: 'mock-user',
      email: 'demo@demo.com',
      fullName: 'Demo User',
      roles: ['PLATFORM_OWNER']
    });
  }

  if (path === '/api/v1/auth/login') {
    return sendJson(res, {
      user: {
        id: 'mock-user',
        email: 'demo@demo.com',
        fullName: 'Demo User',
        roles: ['PLATFORM_OWNER']
      },
      accessToken: 'mock-access-token',
      refreshToken: 'mock-refresh-token'
    });
  }

  if (path === '/api/v1/auth/logout') {
    return sendJson(res, { success: true });
  }

  // Agents messages inbox
  if (path === '/api/v1/agents/messages/inbox') {
    return sendJson(res, []);
  }

  // Agents control room overview
  if (path.match(/\/api\/v1\/agents\/control-room\/overview/)) {
    return sendJson(res, {
      kpis: {
        pusWithAgent: 0,
        checkedIn: 0,
        openIncidents: 0,
        activePanicAlerts: 0
      },
      liveFeed: [],
      puStatuses: []
    });
  }

  // Results endpoint
  if (path === '/api/v1/results') {
    return sendJson(res, []);
  }

  // Incidents endpoint
  if (path === '/api/v1/incidents') {
    return sendJson(res, []);
  }

  // Agents endpoint
  if (path === '/api/v1/agents') {
    return sendJson(res, []);
  }

  // Observers endpoint
  if (path === '/api/v1/observers') {
    return sendJson(res, []);
  }

  // Candidates endpoint
  if (path === '/api/v1/elections/candidates') {
    return sendJson(res, []);
  }

  // Parties endpoint (already exists, but make sure it returns proper data)
  if (path === '/api/v1/parties' || path === '/api/v1/public/parties') {
    return sendJson(res, mockParties);
  }

  // Polling units endpoint
  if (path.match(/\/api\/v1\/geography\/polling-units/)) {
    return sendJson(res, []);
  }

  // Notifications endpoint
  if (path === '/api/v1/notifications') {
    return sendJson(res, []);
  }

  // Users endpoint
  if (path === '/api/v1/admin/users') {
    return sendJson(res, []);
  }

  // Default 404
  sendError(res, `Mock endpoint not found: ${path}`, 404);
});

server.listen(PORT, () => {
  console.log(`\n🎭 Mock backend server running on http://localhost:${PORT}`);
  console.log(`📊 Serving simulation data for demo purposes\n`);
  console.log(`Available endpoints:`);
  console.log(`  GET  /api/v1/health`);
  console.log(`  GET  /api/v1/elections`);
  console.log(`  GET  /api/v1/parties`);
  console.log(`  GET  /api/v1/analytics/dashboard`);
  console.log(`  POST /api/v1/auth/login`);
  console.log(`  GET  /api/v1/auth/me`);
  console.log(``);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Port ${PORT} is already in use`);
    console.error(`   Kill the existing process or use a different port\n`);
    process.exit(1);
  } else {
    console.error(`\n❌ Server error:`, err);
    process.exit(1);
  }
});
