# Database

**PostgreSQL + PostGIS**, **Drizzle ORM**. Authoritative schema `server/src/db/schema.ts`. Generated migrations `drizzle/`. ~60 normalized tables. `gen_random_uuid()`. PostGIS `geometry(Point,4326)`, `MultiPolygon`. FKs + `ON DELETE` policies. Indexes. Unique constraints (incl. idempotency `client_id`, `sync_receipts(clientId,kind)`, `candidate_contest`, `aggregate`).

## Migrate
```bash
pnpm db:migrate          # applies drizzle/, ensures CREATE EXTENSION postgis
pnpm db:generate         # drizzle-kit generate from schema
```

## Seed (simulated demonstration data)
```bash
pnpm db:seed
pnpm db:reset            # non-prod: drop + recreate + migrate + seed
```
Seeds: 9 roles + permissions; 9 dev users (password `DemoPass123!`, DEV ONLY); 36 states + FCT; demo LGAs/wards/polling units (labelled, no invented boundaries); 8 demo parties; demo presidential election + contest + 5 simulated candidates; assignments; simulated published + under-review results; incident category; demo allegation; verification rules. **All labelled simulated.**

## Core tables (section 22)
Identity: users, user_profiles, roles, permissions, role_permissions, user_roles, user_scope_assignments, sessions, devices, auth_events.
Elections: elections, election_types, election_phases, contests, candidates, political_parties, election_parties, candidate_contest_assignments, election_configuration, election_status_history.
Geography: states, lgas, wards, polling_units, constituencies, geographic_versions, geographic_imports.
Observers: observer_profiles, observer_assignments, observer_training, observer_checkins, observer_assignment_history.
Observations: observations, observation_templates, observation_questions, observation_answers, observation_versions.
Results: result_submissions, result_submission_versions, result_candidate_votes, result_source_documents, result_publications, result_corrections, result_discrepancies, result_aggregates, result_aggregate_versions.
Verification: verification_reviews, verification_rules, verification_findings, verification_decisions, verification_history.
Incidents: incidents, incident_categories, incident_versions, incident_reviews, incident_escalations, incident_publications.
Evidence: evidence_assets, evidence_links, evidence_hashes, evidence_metadata, evidence_access_logs, evidence_redactions.
Operations: notifications, notification_preferences, notification_deliveries, sync_receipts, sync_failures, background_jobs, outbox_events, devices, notification push.
Auditing: audit_events, administrative_actions, publication_events, security_events, retention_events.

## PostGIS
Enable `CREATE EXTENSION postgis`. GeoJSON export `ST_AsGeoJSON`. Points `ST_MakePoint`, `ST_SetSRID(...,4326)`. No invented boundaries.
