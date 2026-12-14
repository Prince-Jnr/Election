DO $$ BEGIN
  CREATE TYPE "public"."agent_status" AS ENUM('INVITED', 'ACTIVE', 'DISABLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."agent_checkpoint_type" AS ENUM('ARRIVAL', 'MATERIALS_ARRIVED', 'ACCREDITATION_STARTED', 'VOTING_STARTED', 'VOTING_CLOSED', 'COUNTING_STARTED', 'COUNTING_ENDED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."agent_message_direction" AS ENUM('INBOUND', 'OUTBOUND');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."agent_channel" AS ENUM('WEB', 'MOBILE', 'OFFLINE_SYNC', 'SMS');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."submission_anomaly_type" AS ENUM('GPS_FAR_FROM_PU', 'DUPLICATE_PU_RESULT', 'CONFLICTING_PU_RESULT', 'PHOTO_TIMESTAMP_MISMATCH', 'PANIC_ALERT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "polling_unit_agents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE cascade,
	"agent_code" varchar(32) NOT NULL,
	"full_name" varchar(200) NOT NULL,
	"phone_e164" varchar(32) NOT NULL,
	"phone_last4" varchar(4) NOT NULL,
	"status" "public"."agent_status" DEFAULT 'INVITED' NOT NULL,
	"created_by_user_id" uuid REFERENCES "public"."users"("id") ON DELETE set null,
	"invited_at" timestamp with time zone DEFAULT now() NOT NULL,
	"activated_at" timestamp with time zone,
	"disabled_at" timestamp with time zone,
	"last_checkin_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "pu_agents_user_unique" ON "polling_unit_agents" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "pu_agents_code_unique" ON "polling_unit_agents" USING btree ("agent_code");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "pu_agents_phone_unique" ON "polling_unit_agents" USING btree ("phone_e164");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pu_agents_status_idx" ON "polling_unit_agents" USING btree ("status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "agent_pu_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid NOT NULL REFERENCES "public"."polling_unit_agents"("id") ON DELETE cascade,
	"election_id" uuid NOT NULL REFERENCES "public"."elections"("id") ON DELETE cascade,
	"polling_unit_id" uuid NOT NULL REFERENCES "public"."polling_units"("id") ON DELETE cascade,
	"contest_id" uuid REFERENCES "public"."contests"("id") ON DELETE set null,
	"status" varchar(24) DEFAULT 'ACTIVE' NOT NULL,
	"assigned_by_user_id" uuid REFERENCES "public"."users"("id") ON DELETE set null,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "agent_pu_assignments_agent_election_unique" ON "agent_pu_assignments" USING btree ("agent_id", "election_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_pu_assignments_election_pu_idx" ON "agent_pu_assignments" USING btree ("election_id", "polling_unit_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "agent_checkins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL REFERENCES "public"."polling_unit_agents"("id") ON DELETE cascade,
	"election_id" uuid NOT NULL REFERENCES "public"."elections"("id") ON DELETE cascade,
	"polling_unit_id" uuid NOT NULL REFERENCES "public"."polling_units"("id") ON DELETE cascade,
	"assignment_id" uuid REFERENCES "public"."agent_pu_assignments"("id") ON DELETE set null,
	"type" varchar(16) NOT NULL,
	"location" geometry(Point,4326),
	"gps_accuracy_meters" double precision,
	"distance_from_pu_meters" double precision,
	"is_suspicious_gps" boolean DEFAULT false NOT NULL,
	"channel" "public"."agent_channel" DEFAULT 'WEB' NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "agent_checkins_client_unique" ON "agent_checkins" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_checkins_agent_idx" ON "agent_checkins" USING btree ("agent_id", "occurred_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_checkins_pu_idx" ON "agent_checkins" USING btree ("election_id", "polling_unit_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "agent_checkpoints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL REFERENCES "public"."polling_unit_agents"("id") ON DELETE cascade,
	"election_id" uuid NOT NULL REFERENCES "public"."elections"("id") ON DELETE cascade,
	"polling_unit_id" uuid NOT NULL REFERENCES "public"."polling_units"("id") ON DELETE cascade,
	"checkpoint_type" "public"."agent_checkpoint_type" NOT NULL,
	"notes" text,
	"location" geometry(Point,4326),
	"distance_from_pu_meters" double precision,
	"is_suspicious_gps" boolean DEFAULT false NOT NULL,
	"channel" "public"."agent_channel" DEFAULT 'WEB' NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "agent_checkpoints_client_unique" ON "agent_checkpoints" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_checkpoints_pu_idx" ON "agent_checkpoints" USING btree ("election_id", "polling_unit_id", "checkpoint_type", "occurred_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "agent_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid,
	"agent_id" uuid NOT NULL REFERENCES "public"."polling_unit_agents"("id") ON DELETE cascade,
	"election_id" uuid NOT NULL REFERENCES "public"."elections"("id") ON DELETE cascade,
	"polling_unit_id" uuid REFERENCES "public"."polling_units"("id") ON DELETE set null,
	"direction" "public"."agent_message_direction" NOT NULL,
	"channel" "public"."agent_channel" DEFAULT 'WEB' NOT NULL,
	"sender_user_id" uuid REFERENCES "public"."users"("id") ON DELETE set null,
	"body" text NOT NULL,
	"quick_status" varchar(64),
	"is_urgent" boolean DEFAULT false NOT NULL,
	"is_panic" boolean DEFAULT false NOT NULL,
	"acknowledged_by_user_id" uuid REFERENCES "public"."users"("id") ON DELETE set null,
	"acknowledged_at" timestamp with time zone,
	"provider_message_id" text,
	"delivery_status" varchar(24) DEFAULT 'RECEIVED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "agent_messages_client_unique" ON "agent_messages" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_messages_agent_idx" ON "agent_messages" USING btree ("agent_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_messages_panic_idx" ON "agent_messages" USING btree ("election_id", "is_panic", "acknowledged_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "sms_inbound_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" varchar(32) NOT NULL,
	"provider_message_id" text,
	"sender_phone_e164" varchar(32) NOT NULL,
	"raw_text" text NOT NULL,
	"parsed_command" varchar(32),
	"parsed_payload" jsonb,
	"matched_agent_id" uuid REFERENCES "public"."polling_unit_agents"("id") ON DELETE set null,
	"status" varchar(32) NOT NULL,
	"error_reason" text,
	"reply_text" text,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sms_inbound_sender_idx" ON "sms_inbound_logs" USING btree ("sender_phone_e164", "created_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sms_inbound_provider_msg_unique" ON "sms_inbound_logs" ("provider", "provider_message_id") WHERE "provider_message_id" IS NOT NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "submission_anomaly_flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_type" varchar(32) NOT NULL,
	"target_id" uuid NOT NULL,
	"election_id" uuid NOT NULL REFERENCES "public"."elections"("id") ON DELETE cascade,
	"polling_unit_id" uuid REFERENCES "public"."polling_units"("id") ON DELETE set null,
	"agent_id" uuid REFERENCES "public"."polling_unit_agents"("id") ON DELETE set null,
	"flag_type" "public"."submission_anomaly_type" NOT NULL,
	"severity" varchar(16) DEFAULT 'WARNING' NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by_user_id" uuid REFERENCES "public"."users"("id") ON DELETE set null,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "submission_anomaly_target_idx" ON "submission_anomaly_flags" USING btree ("target_type", "target_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "submission_anomaly_election_idx" ON "submission_anomaly_flags" USING btree ("election_id", "polling_unit_id");--> statement-breakpoint

ALTER TABLE "observations" ADD COLUMN IF NOT EXISTS "agent_id" uuid REFERENCES "public"."polling_unit_agents"("id");--> statement-breakpoint
ALTER TABLE "result_submissions" ADD COLUMN IF NOT EXISTS "agent_id" uuid REFERENCES "public"."polling_unit_agents"("id");--> statement-breakpoint
ALTER TABLE "result_submissions" ADD COLUMN IF NOT EXISTS "submission_location" geometry(Point,4326);--> statement-breakpoint
ALTER TABLE "result_submissions" ADD COLUMN IF NOT EXISTS "suspicious_flags" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "result_submissions" ADD COLUMN IF NOT EXISTS "is_flagged_suspicious" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN IF NOT EXISTS "agent_id" uuid REFERENCES "public"."polling_unit_agents"("id");--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN IF NOT EXISTS "is_urgent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN IF NOT EXISTS "is_panic" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "evidence_assets" ADD COLUMN IF NOT EXISTS "agent_id" uuid REFERENCES "public"."polling_unit_agents"("id");--> statement-breakpoint
ALTER TABLE "evidence_assets" ADD COLUMN IF NOT EXISTS "exif_captured_at" timestamp with time zone;
