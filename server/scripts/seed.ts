/**
 * Demonstration seed (section 27). ALL data is SIMULATED and clearly labelled.
 * Controlled dev accounts (never expose in production). No official boundaries invented.
 */
import pg from "pg";
import { loadServerEnv } from "@ewn/config";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@ewn/permissions";
import { hashPassword } from "../src/lib/password";

const env = loadServerEnv();
const pool = new pg.Pool({ connectionString: env.databaseUrl });

const ROLES = [
  "PLATFORM_OWNER",
  "TECHNICAL_ADMINISTRATOR",
  "NATIONAL_COORDINATOR",
  "STATE_COORDINATOR",
  "LGA_COORDINATOR",
  "VERIFICATION_OFFICER",
  "OBSERVER",
  "ANALYST",
  "READ_ONLY_INSTITUTIONAL_VIEWER",
] as const;

const DEMO_PASSWORD = "DemoPass123!";

// 36 states + FCT (factual names; boundaries NOT invented — isDemo=true, no official geometry)
const NIGERIAN_STATES = [
  ["AB", "Abia", false], ["AD", "Adamawa", false], ["AK", "Akwa Ibom", false], ["AN", "Anambra", false],
  ["BA", "Bauchi", false], ["BY", "Bayelsa", false], ["BE", "Benue", false], ["BO", "Borno", false],
  ["CR", "Cross River", false], ["DE", "Delta", false], ["EB", "Ebonyi", false], ["ED", "Edo", false],
  ["EK", "Ekiti", false], ["EN", "Enugu", false], ["GO", "Gombe", false], ["IM", "Imo", false],
  ["JI", "Jigawa", false], ["KD", "Kaduna", false], ["KN", "Kano", false], ["KT", "Katsina", false],
  ["KE", "Kebbi", false], ["KO", "Kogi", false], ["KW", "Kwara", false], ["LA", "Lagos", false],
  ["NA", "Nasarawa", false], ["NI", "Niger", false], ["OG", "Ogun", false], ["ON", "Ondo", false],
  ["OS", "Osun", false], ["OY", "Oyo", false], ["PL", "Plateau", false], ["RI", "Rivers", false],
  ["SO", "Sokoto", false], ["TA", "Taraba", false], ["YO", "Yobe", false], ["ZA", "Zamfara", false], ["FC", "Federal Capital Territory", true],
] as const;

const PARTIES = [
  ["All Progressives Congress", "APC", "#12B76A", "green"],
  ["Peoples Democratic Party", "PDP", "#155EEF", "blue"],
  ["Labour Party", "LP", "#F04438", "red"],
  ["New Nigeria Peoples Party", "NNPP", "#F79009", "amber"],
  ["All Progressives Grand Alliance", "APGA", "#2878FF", "blue"],
  ["Social Democratic Party", "SDP", "#091C42", "navy"],
  ["Accord", "A", "#22C7E8", "cyan"],
  ["African Democratic Congress", "ADC", "#94A3B8", "grey"],
] as const;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

async function main() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // roles + permissions
    for (const p of PERMISSIONS) await client.query(`INSERT INTO permissions (key) VALUES ($1) ON CONFLICT (key) DO NOTHING`, [p]);
    for (const r of ROLES) {
      const ins = await client.query(`INSERT INTO roles (name, is_system) VALUES ($1, true) ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id`, [r]);
      const roleId = ins.rows[0].id as string;
      const perms = r === "PLATFORM_OWNER" || r === "TECHNICAL_ADMINISTRATOR" ? PERMISSIONS : ROLE_PERMISSIONS[r];
      for (const p of perms) {
        await client.query(`INSERT INTO role_permissions (role_id, permission_id) SELECT $1, id FROM permissions WHERE key=$2 ON CONFLICT DO NOTHING`, [roleId, p]);
      }
    }

    async function roleId(name: string): Promise<string> {
      const r = await client.query(`SELECT id FROM roles WHERE name=$1`, [name]);
      return r.rows[0].id as string;
    }

    // demo users (DEV ONLY — never production)
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const demoUsers: { role: (typeof ROLES)[number]; email: string; name: string }[] = [
      { role: "PLATFORM_OWNER", email: "owner@demo.ewn.ng", name: "Amara Okafor (Platform Owner)" },
      { role: "TECHNICAL_ADMINISTRATOR", email: "techadmin@demo.ewn.ng", name: "Tunde Bello (Technical Administrator)" },
      { role: "NATIONAL_COORDINATOR", email: "national@demo.ewn.ng", name: "Chiamaka Eze (National Coordinator)" },
      { role: "STATE_COORDINATOR", email: "state@demo.ewn.ng", name: "Yusuf Abubakar (State Coordinator)" },
      { role: "LGA_COORDINATOR", email: "lga@demo.ewn.ng", name: "Bisi Adeyemi (LGA Coordinator)" },
      { role: "VERIFICATION_OFFICER", email: "verifier@demo.ewn.ng", name: "Ngozi Nwosu (Verification Officer)" },
      { role: "OBSERVER", email: "observer@demo.ewn.ng", name: "Musa Sani (Observer)" },
      { role: "ANALYST", email: "analyst@demo.ewn.ng", name: "Folake Ade (Analyst)" },
      { role: "READ_ONLY_INSTITUTIONAL_VIEWER", email: "viewer@demo.ewn.ng", name: "Institution Viewer" },
    ];

    const userIds: Record<string, string> = {};
    for (const u of demoUsers) {
      const ins = await client.query(`INSERT INTO users (email, password_hash, full_name, status, email_verified_at) VALUES ($1,$2,$3,'ACTIVE', now()) ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash RETURNING id`, [u.email, passwordHash, u.name]);
      const uid = ins.rows[0].id as string;
      userIds[u.role] = uid;
      await client.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [uid, await roleId(u.role)]);
      await client.query(`INSERT INTO user_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [uid]);
    }

    // geography
    const stateIds: Record<string, string> = {};
    for (const [code, name, isFct] of NIGERIAN_STATES) {
      const ins = await client.query(`INSERT INTO states (code, name, slug, is_fct, is_demo) VALUES ($1,$2,$3,$4,true) ON CONFLICT (code) DO UPDATE SET name=EXCLUDED.name RETURNING id`, [code, name, slug(name), isFct]);
      stateIds[code] = ins.rows[0].id as string;
    }

    // sample LGA + ward + polling units per state (SIMULATED; not official boundaries)
    const samplePollingUnits: { stateCode: string; lgaId: string; wardId: string; puId: string; registered: number }[] = [];
    for (const [code, name] of NIGERIAN_STATES) {
      const stateId = stateIds[code]!;
      const lgaName = `${name} Central (Demo LGA)`;
      const lga = await client.query(`INSERT INTO lgas (state_id, code, name, is_demo) VALUES ($1,$2,$3,true) ON CONFLICT (code) DO NOTHING RETURNING id`, [stateId, `${code}-LGA-01`, lgaName]);
      const lgaId = (lga.rows[0]?.id as string) ?? (await client.query(`SELECT id FROM lgas WHERE code=$1`, [`${code}-LGA-01`])).rows[0].id;
      const ward = await client.query(`INSERT INTO wards (lga_id, state_id, code, name, is_demo) VALUES ($1,$2,$3,$4,true) ON CONFLICT (code) DO NOTHING RETURNING id`, [lgaId, stateId, `${code}-W-01`, "Ward 1 (Demo)"]);
      const wardId = (ward.rows[0]?.id as string) ?? (await client.query(`SELECT id FROM wards WHERE code=$1`, [`${code}-W-01`])).rows[0].id;
      for (let p = 1; p <= 3; p++) {
        const registered = 250 + ((code.charCodeAt(0) + p) % 150);
        const pu = await client.query(
          `INSERT INTO polling_units (ward_id, lga_id, state_id, code, name, registered_voters, is_demo, location) VALUES ($1,$2,$3,$4,$5,$6,true, ST_SetSRID(ST_MakePoint($7,$8),4326)) ON CONFLICT (code) DO NOTHING RETURNING id`,
          [wardId, lgaId, stateId, `${code}-PU-${String(p).padStart(3, "0")}`, `Demo Polling Unit ${p}`, registered, 8.0 + (p * 0.01), 3.5 + (code.charCodeAt(0) % 10) * 0.1],
        );
        const puId = (pu.rows[0]?.id as string) ?? (await client.query(`SELECT id FROM polling_units WHERE code=$1`, [`${code}-PU-${String(p).padStart(3, "0")}`])).rows[0].id;
        samplePollingUnits.push({ stateCode: code, lgaId, wardId, puId, registered });
      }
    }

    // parties
    const partyIds: string[] = [];
    for (const [name, abbr, color] of PARTIES) {
      const ins = await client.query(`INSERT INTO political_parties (name, abbreviation, short_name, slug, color, is_demo) VALUES ($1,$2,$2,$3,$4,true) ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name RETURNING id`, [name, abbr, slug(name), color]);
      partyIds.push(ins.rows[0].id as string);
    }

    // demo election (Presidential) — SIMULATED
    const election = await client.query(
      `INSERT INTO elections (slug, name, type, status, election_date, jurisdiction_level, is_demo, is_published, created_by, description)
       VALUES ('demo-presidential-2026','SEMS Demo Presidential Election 2026','PRESIDENTIAL','ACTIVE', now(), 'COUNTRY', true, true, $1, $2)
       ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name RETURNING id`,
      [userIds.PLATFORM_OWNER, "SIMULATED DEMONSTRATION DATA — NOT AN OFFICIAL ELECTION"],
    );
    const electionId = election.rows[0].id as string;
    for (const pid of partyIds) await client.query(`INSERT INTO election_parties (election_id, party_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [electionId, pid]);

    const contest = await client.query(`INSERT INTO contests (election_id, name, type, description) VALUES ($1,'President & Vice-President','PRESIDENTIAL','Demo presidential contest') RETURNING id`, [electionId]);
    const contestId = contest.rows[0].id as string;

    // candidates (clearly simulated names)
    const demoCandidates = [
      ["Adaeze Okonkwo", 0], ["Bello Mohammed", 1], ["Chidi Nwachukwu", 2], ["Damilola Adebayo", 3], ["Emeka Obi", 4],
    ] as const;
    const candidateIds: string[] = [];
    for (const [name, partyIdx] of demoCandidates) {
      const ins = await client.query(`INSERT INTO candidates (full_name, slug, party_id, is_demo, bio) VALUES ($1,$2,$3,true,$4) ON CONFLICT DO NOTHING RETURNING id`, [name, slug(name), partyIds[partyIdx], "Simulated demonstration candidate — not a real person."]);
      const cid = (ins.rows[0]?.id as string) ?? (await client.query(`SELECT id FROM candidates WHERE slug=$1`, [slug(name)])).rows[0].id;
      candidateIds.push(cid);
      await client.query(`INSERT INTO candidate_contest_assignments (candidate_id, contest_id, party_id, ballot_number) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [cid, contestId, partyIds[partyIdx], candidateIds.length]);
    }

    // observer profile for demo observer + scope
    const obsUserId = userIds.OBSERVER!;
    const observer = await client.query(`INSERT INTO observer_profiles (user_id, observer_code, status, organization, training_completed_at, training_score) VALUES ($1,'EWN-OBS-DEMO1','ACTIVE','Demo Civil Society', now(), 95) ON CONFLICT (user_id) DO UPDATE SET status='ACTIVE' RETURNING id`, [obsUserId]);
    const observerId = observer.rows[0].id as string;

    // assign observer to first few polling units
    for (const pu of samplePollingUnits.slice(0, 3)) {
      await client.query(`INSERT INTO observer_assignments (observer_id, election_id, polling_unit_id, contest_id, status, assigned_by, accepted_at) VALUES ($1,$2,$3,$4,'ACCEPTED',$5, now()) ON CONFLICT DO NOTHING`, [observerId, electionId, pu.puId, contestId, userIds.NATIONAL_COORDINATOR]);
    }

    // state coordinator scoped to Lagos; LGA coordinator scoped
    await client.query(`INSERT INTO user_scope_assignments (user_id, level, state_id) VALUES ($1,'STATE',$2) ON CONFLICT DO NOTHING`, [userIds.STATE_COORDINATOR, stateIds.LA]);

    // seed some submissions across states (SIMULATED). Mostly published; a couple under review; one arithmetic-failed.
    let n = 0;
    for (const pu of samplePollingUnits) {
      n++;
      // skip ~1/3 of units to demonstrate "missing != zero"
      if (n % 3 === 0) continue;
      const base = pu.registered - 20;
      const votesPerCandidate = candidateIds.map((_, i) => Math.floor(base / candidateIds.length) + ((n + i) % 5));
      const validVotes = votesPerCandidate.reduce((a, b) => a + b, 0);
      const invalidVotes = 3 + (n % 4);
      const totalBallotsCast = validVotes + invalidVotes;
      const accredited = Math.min(pu.registered, totalBallotsCast + 5);
      const published = n % 4 !== 0; // ~3/4 published, rest under review
      const status = published ? "PUBLISHED" : "UNDER_REVIEW";
      const clientId = crypto.randomUUID();
      const sub = await client.query(
        `INSERT INTO result_submissions (client_id, election_id, contest_id, polling_unit_id, state_id, lga_id, ward_id, observer_id, submitted_by_user_id, status, sync_state, version, registered_voters, accredited_voters, total_ballots_cast, valid_votes, invalid_votes, rejected_ballots, arithmetic_ok, source, submitted_at, is_official_declaration)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'APPROVED',1,$11,$12,$13,$14,$15,1,true,'WEB', now(), false) ON CONFLICT (client_id) DO NOTHING RETURNING id`,
        [clientId, electionId, contestId, pu.puId, stateIds[pu.stateCode], pu.lgaId, pu.wardId, observerId, obsUserId, status, pu.registered, accredited, totalBallotsCast, validVotes, invalidVotes],
      );
      const subId = sub.rows[0]?.id as string | undefined;
      if (!subId) continue;
      for (let c = 0; c < candidateIds.length; c++) {
        await client.query(`INSERT INTO result_candidate_votes (result_submission_id, candidate_id, votes) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [subId, candidateIds[c], votesPerCandidate[c]]);
      }
      await client.query(`INSERT INTO result_submission_versions (result_submission_id, version, snapshot, status, change_reason) VALUES ($1,1,$2::jsonb,$3,'seed')`, [subId, JSON.stringify({ seeded: true }), status]);
      if (published) await client.query(`INSERT INTO result_publications (result_submission_id, published_by) VALUES ($1,$2)`, [subId, userIds.NATIONAL_COORDINATOR]);
    }

    // incident categories
    const incCats = ["VIOLENCE","INTIMIDATION","VOTER_SUPPRESSION_ALLEGATION","VOTE_BUYING_ALLEGATION","BALLOT_INTERFERENCE","PROCEDURAL_IRREGULARITY","POLLING_DISRUPTION","LOGISTICS_ISSUE","ACCESSIBILITY_ISSUE","EQUIPMENT_MALFUNCTION","SECURITY_CONCERN","OTHER"];
    for (const k of incCats) await client.query(`INSERT INTO incident_categories (key, label) VALUES ($1,$1) ON CONFLICT (key) DO NOTHING`, [k]);

    // a demo incident (allegation; not public; not verified)
    const firstPu = samplePollingUnits[0]!;
    await client.query(
      `INSERT INTO incidents (client_id, election_id, category, severity, status, claim_status, title, description, reported_by_user_id, observer_id, state_id, lga_id, ward_id, polling_unit_id, is_public, source)
       VALUES (gen_random_uuid(),$1,'PROCEDURAL_IRREGULARITY','MEDIUM','UNDER_REVIEW','ALLEGATION','Demo: queue management reported','Simulated allegation for demonstration; not verified.',$2,$3,$4,$5,$6,$7,false,'WEB') ON CONFLICT DO NOTHING`,
      [electionId, obsUserId, observerId, stateIds[firstPu.stateCode], firstPu.lgaId, firstPu.wardId, firstPu.puId],
    );

    // verification rules
    await client.query(`INSERT INTO verification_rules (election_id, name, rule, is_active) VALUES ($1,'Arithmetic reconciliation', $2::jsonb, true)`, [electionId, JSON.stringify({ require: ["totalBallotsCast=validVotes+invalidVotes", "validVotes=sum(candidateVotes)", "totalBallotsCast<=accreditedVoters", "accreditedVoters<=registeredVoters"] })]);

    await client.query("COMMIT");
    console.log(`[seed] complete. demo election=${electionId} contest=${contestId}`);
    console.log(`[seed] ${NIGERIAN_STATES.length} states, ${partyIds.length} parties, ${candidateIds.length} candidates, ${samplePollingUnits.length} polling units`);
    console.log(`[seed] demo password for all accounts: ${DEMO_PASSWORD} (DEV ONLY — never use in production)`);
  } catch (e) {
    await client.query("ROLLBACK");
    console.error("[seed] failed", e);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
