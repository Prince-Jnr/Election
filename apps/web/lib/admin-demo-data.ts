const DEMO_ELECTION_ID = "a431b270-9d8e-47a1-bc8f-8538b25782e1";
const DEMO_PARTY_IDS = ["a91b1032-90df-4708-a183-6cc40f024e10", "be81d985-54d8-46a9-907b-793f5d529377"] as const;
const DEMO_RESULT_IDS = ["c2aa56cb-a33f-4160-a215-b1b7028f6801", "db642d0d-b752-4532-bacf-883641d0a022"] as const;
const DEMO_POLLING_UNIT_IDS = ["f12a101e-7ff8-4a3e-9f48-179f3ec20414", "f22a102e-7ff8-4a3e-9f48-179f3ec20422"] as const;
const CREATED_AT = "2026-12-08T10:30:00.000Z";
const SUBMITTED_AT = "2026-12-09T08:45:00.000Z";

const demoParties = [
  {
    id: DEMO_PARTY_IDS[0],
    name: "National Reform Party",
    abbreviation: "NRP",
    color: "#2E9B3E",
    logoUrl: null,
    description: "Registered party profile.",
    foundedYear: 2005,
    headOffice: "Abuja",
    website: null,
    createdAt: CREATED_AT,
  },
  {
    id: DEMO_PARTY_IDS[1],
    name: "People's Democratic Alliance",
    abbreviation: "PDA",
    color: "#E2A03F",
    logoUrl: null,
    description: "Registered party profile.",
    foundedYear: 2011,
    headOffice: "Lagos",
    website: null,
    createdAt: CREATED_AT,
  },
];

const demoElection = {
  id: DEMO_ELECTION_ID,
  name: "2027 National General Election",
  slug: "2027-national-general-election",
  type: "PRESIDENTIAL",
  status: "SCHEDULED",
  isPublished: true,
  electionDate: "2027-02-20T00:00:00.000Z",
  description: "National general election schedule.",
  createdAt: CREATED_AT,
};

const demoPollingUnits = [
  {
    id: DEMO_POLLING_UNIT_IDS[0],
    code: "LA/IKJ/05/014",
    name: "Ikeja Primary School — PU 014",
    slug: "ikeja-primary-school-pu-014",
    parentId: "d3fe046c-25bd-4eb6-84d0-2164f44f2014",
    lat: 6.6018,
    lng: 3.3515,
    registeredVoters: 1264,
  },
  {
    id: DEMO_POLLING_UNIT_IDS[1],
    code: "TA/JAL/03/022",
    name: "Jalingo Model School — PU 022",
    slug: "jalingo-model-school-pu-022",
    parentId: "d3fe046c-25bd-4eb6-84d0-2164f44f2022",
    lat: 8.8937,
    lng: 11.3596,
    registeredVoters: 987,
  },
];

const demoResults = [
  {
    id: DEMO_RESULT_IDS[0],
    status: "VERIFIED",
    arithmeticOk: true,
    totalBallotsCast: 684,
    validVotes: 669,
    invalidVotes: 15,
    rejectedBallots: 0,
    registeredVoters: 1264,
    accreditedVoters: 702,
    submittedAt: SUBMITTED_AT,
    pollingUnitId: DEMO_POLLING_UNIT_IDS[0],
    pollingUnit: { name: demoPollingUnits[0].name, code: demoPollingUnits[0].code },
    submittedBy: { fullName: "Amaka Nwosu" },
  },
  {
    id: DEMO_RESULT_IDS[1],
    status: "UNDER_REVIEW",
    arithmeticOk: true,
    totalBallotsCast: 512,
    validVotes: 501,
    invalidVotes: 11,
    rejectedBallots: 0,
    registeredVoters: 987,
    accreditedVoters: 528,
    submittedAt: "2026-12-09T09:18:00.000Z",
    pollingUnitId: DEMO_POLLING_UNIT_IDS[1],
    pollingUnit: { name: demoPollingUnits[1].name, code: demoPollingUnits[1].code },
    submittedBy: { fullName: "Musa Bello" },
  },
];

const demoObservers = [
  {
    observer: {
      id: "e745a87f-8cee-4238-a8b8-ef5acbd32041",
      observerCode: "OBS-LA-2041",
      status: "ACTIVE",
      trainingCompletedAt: "2026-12-01T10:00:00.000Z",
      createdAt: CREATED_AT,
    },
    user: { fullName: "Amaka Nwosu", email: "amaka.nwosu@example.test", phone: "+234 800 000 0141" },
  },
  {
    observer: {
      id: "e745a87f-8cee-4238-a8b8-ef5acbd32187",
      observerCode: "OBS-TA-1187",
      status: "PENDING",
      trainingCompletedAt: null,
      createdAt: "2026-12-07T14:15:00.000Z",
    },
    user: { fullName: "Musa Bello", email: "musa.bello@example.test", phone: "+234 800 000 0227" },
  },
];

const demoDashboard = {
  totalPollingUnits: 240,
  reportingPollingUnits: 184,
  pendingPollingUnits: 56,
  validatedSubmissions: 145,
  pendingSubmissions: 21,
  flaggedSubmissions: 11,
  failedSubmissions: 7,
  openIncidents: 3,
  hourlyResults: [6, 12, 19, 16, 28, 35, 44, 38, 57, 63, 72, 81, 76, 94, 108, 121],
  previousHourlyResults: [3, 8, 11, 14, 20, 23, 28, 31, 34, 39, 43, 48, 51, 58, 64, 69],
  verifiedPerDay: [42, 68, 71, 55, 83, 95, 118],
  recentResults: [
    {
      id: DEMO_RESULT_IDS[0],
      pollingUnitId: demoPollingUnits[0].code,
      totalBallotsCast: 684,
      observer: "Amaka Nwosu",
      verifier: "Daniel Okafor",
      submittedAt: SUBMITTED_AT,
      issues: 0,
      note: "Arithmetic verified",
      lga: "Ikeja",
    },
    {
      id: DEMO_RESULT_IDS[1],
      pollingUnitId: demoPollingUnits[1].code,
      totalBallotsCast: 512,
      observer: "Musa Bello",
      verifier: "Pending review",
      submittedAt: "2026-12-09T09:18:00.000Z",
      issues: 1,
      note: "Awaiting verification",
      lga: "Jalingo",
    },
  ],
};

const demoData: Record<string, unknown> = {
  "/analytics/dashboard": demoDashboard,
  "/elections": [demoElection],
  "/elections/parties": demoParties,
  "/elections/candidates": [
    {
      id: "fb93d34c-0f50-4a2d-9e03-11c70ea1c001",
      fullName: "Amina Yusuf",
      party: { name: demoParties[0].name, abbreviation: demoParties[0].abbreviation },
      status: "APPROVED",
      incumbentStatus: null,
      ballotNumber: 1,
      biography: "Candidate profile.",
    },
    {
      id: "fb93d34c-0f50-4a2d-9e03-11c70ea1c002",
      fullName: "Chidi Okafor",
      party: { name: demoParties[1].name, abbreviation: demoParties[1].abbreviation },
      status: "APPROVED",
      incumbentStatus: null,
      ballotNumber: 2,
      biography: "Candidate profile.",
    },
  ],
  "/results": demoResults,
  "/results/queue/pending": [
    {
      id: DEMO_RESULT_IDS[1],
      status: "UNDER_REVIEW",
      pollingUnitId: DEMO_POLLING_UNIT_IDS[1],
      arithmeticOk: true,
      totalBallotsCast: 512,
      validVotes: 501,
      invalidVotes: 11,
      submittedAt: "2026-12-09T09:18:00.000Z",
    },
  ],
  "/incidents": [
    {
      id: "f073320a-e70d-4736-8ca6-f87356e7c001",
      title: "Late opening at Ikeja Primary School",
      category: "POLLING_UNIT",
      severity: "MEDIUM",
      status: "OPEN",
      claimStatus: "UNREVIEWED",
      isPublic: true,
      description: "Voting commenced later than scheduled. An assigned field observer submitted a report.",
      createdAt: "2026-12-09T08:10:00.000Z",
    },
  ],
  "/observers": demoObservers,
  "/geography/states": [
    { id: "6c4a8f4f-4e80-4b9e-9a7f-d29b561d0001", code: "LA", name: "Lagos", slug: "lagos", parentId: null },
    { id: "6c4a8f4f-4e80-4b9e-9a7f-d29b561d0002", code: "TA", name: "Taraba", slug: "taraba", parentId: null },
  ],
  "/geography/lgas": [
    { id: "6c4a8f4f-4e80-4b9e-9a7f-d29b561d1001", code: "LA-IKJ", name: "Ikeja", slug: "ikeja", parentId: "6c4a8f4f-4e80-4b9e-9a7f-d29b561d0001" },
    { id: "6c4a8f4f-4e80-4b9e-9a7f-d29b561d1002", code: "TA-JAL", name: "Jalingo", slug: "jalingo", parentId: "6c4a8f4f-4e80-4b9e-9a7f-d29b561d0002" },
  ],
  "/geography/wards": [
    { id: "d3fe046c-25bd-4eb6-84d0-2164f44f2014", code: "LA-IKJ-05", name: "Ikeja Central", slug: "ikeja-central", parentId: "6c4a8f4f-4e80-4b9e-9a7f-d29b561d1001" },
    { id: "d3fe046c-25bd-4eb6-84d0-2164f44f2022", code: "TA-JAL-03", name: "Jalingo Central", slug: "jalingo-central", parentId: "6c4a8f4f-4e80-4b9e-9a7f-d29b561d1002" },
  ],
  "/geography/polling-units": demoPollingUnits,
  "/admin/audit": [
    { id: "aa67edbb-32be-49b2-ad79-b30fdc401001", action: "result.verified", targetType: "result", targetId: DEMO_RESULT_IDS[0], createdAt: SUBMITTED_AT },
    { id: "aa67edbb-32be-49b2-ad79-b30fdc401002", action: "observer.registered", targetType: "observer", targetId: "e745a87f-8cee-4238-a8b8-ef5acbd32187", createdAt: "2026-12-07T14:15:00.000Z" },
  ],
  "/admin/security-events": [
    { id: "997806d0-6a61-4c3b-8b05-2f4e73360001", eventType: "auth.login", createdAt: "2026-12-09T08:00:00.000Z" },
    { id: "997806d0-6a61-4c3b-8b05-2f4e73360002", eventType: "role.assignment", createdAt: "2026-12-08T15:40:00.000Z" },
  ],
  "/notifications": [
    {
      id: "8a65a137-554b-4fd8-86eb-39f6804c0001",
      title: "New result submitted",
      body: "A result from Ikeja Primary School — PU 014 is ready for review.",
      kind: "RESULT_SUBMITTED",
      readAt: null,
      createdAt: SUBMITTED_AT,
    },
    {
      id: "8a65a137-554b-4fd8-86eb-39f6804c0002",
      title: "Observer training completed",
      body: "Amaka Nwosu has completed observer training.",
      kind: "OBSERVER_UPDATED",
      readAt: "2026-12-08T11:00:00.000Z",
      createdAt: "2026-12-08T10:00:00.000Z",
    },
  ],
  "/admin/users": [
    { id: "bcf87390-c201-4199-827e-4d62a4470001", email: "amaka.nwosu@example.test", fullName: "Amaka Nwosu", status: "ACTIVE", mfaEnabled: true, createdAt: CREATED_AT, roles: ["OBSERVER"] },
    { id: "bcf87390-c201-4199-827e-4d62a4470002", email: "daniel.okafor@example.test", fullName: "Daniel Okafor", status: "ACTIVE", mfaEnabled: true, createdAt: "2026-12-02T09:00:00.000Z", roles: ["VERIFICATION_OFFICER"] },
  ],
  "/admin/roles": [
    { id: "cc9e3471-0405-49e1-9c5e-2b9a2c340001", name: "PLATFORM_OWNER", isSystem: true },
    { id: "cc9e3471-0405-49e1-9c5e-2b9a2c340002", name: "NATIONAL_COORDINATOR", isSystem: true },
    { id: "cc9e3471-0405-49e1-9c5e-2b9a2c340003", name: "VERIFICATION_OFFICER", isSystem: true },
    { id: "cc9e3471-0405-49e1-9c5e-2b9a2c340004", name: "OBSERVER", isSystem: true },
    { id: "cc9e3471-0405-49e1-9c5e-2b9a2c340005", name: "ANALYST", isSystem: true },
  ],
};

export function isAdminDemoModeEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ADMIN_DEMO_MODE === "true";
}

export function withAdminDemoData<T>(path: string, data: T): T {
  if (!isAdminDemoModeEnabled()) return data;

  const normalizedPath = path.split("?")[0].replace(/\/+$/, "") || "/";
  if (normalizedPath === "/analytics/dashboard" && path.includes("electionId=") && path.includes("contestId=")) {
    return data;
  }
  const fixture = demoData[normalizedPath];
  if (fixture) return fixture as T;

  if (normalizedPath === "/analytics/dashboard") return demoDashboard as T;

  if (normalizedPath.startsWith("/results/") && normalizedPath !== "/results/queue/pending") {
    const result = demoResults.find((row) => row.id === normalizedPath.split("/").at(-1));
    if (result) return result as T;
  }

  if (/^\/verification\/results\/[^/]+\/history$/.test(normalizedPath)) {
    return [
      { action: "submitted", createdAt: SUBMITTED_AT, actorName: "Amaka Nwosu" },
      { action: "verification_started", createdAt: "2026-12-09T09:18:00.000Z", actorName: "Daniel Okafor" },
    ] as T;
  }

  return data;
}
