# SEMS SMS Fallback & Field Messaging Architecture

## 1. SMS Command Grammar

Registered active Polling Unit Agents assigned to a polling unit can submit fallback updates over SMS when data connectivity is unavailable.

| Command | Format | Effect |
| --- | --- | --- |
| Check-in / Check-out | `CHK <PU_CODE>` or `CHK <PU_CODE> OUT` | Records GPS-free SMS check-in/out for the assigned PU |
| Checkpoint | `CHK <PU_CODE> <STAGE>` | Logs stage: `ARRIVAL`, `MATERIALS`, `ACCREDITATION`, `VOTING`, `CLOSED`, `COUNTING`, `ENDED` |
| Result tally | `RES <PU_CODE> <PARTY> <COUNT> [<PARTY> <COUNT> ...] [ACC <N>] [INV <N>] [REJ <N>] [REG <N>]` | Enters `result_submissions` queue (`UNDER_REVIEW` or `VALIDATION_FAILED`, never public directly) |
| Incident report | `INC <PU_CODE> <CATEGORY> [LOW\|MEDIUM\|HIGH\|CRITICAL] [notes...]` | Logs incident (`LOGISTICS`, `EQUIPMENT`, `VIOLENCE`, `INTIMIDATION`, `DISRUPTION`, `BALLOT`, `SECURITY`, `OTHER`) |
| Control-room message | `MSG <PU_CODE> <text...>` | Sends inbound update to control-room inbox |
| Urgent panic | `PANIC <PU_CODE> [text...]` | Creates urgent panic message + `PANIC_ALERT` anomaly + notifies control-room staff |

Malformed commands never crash the server: they are logged to `sms_inbound_logs` (`status = MALFORMED`) and receive a concise syntax hint reply.

## 2. Gateway Adapter & Provider Swap Design

`server/src/lib/sms/adapter.ts` defines the `SmsAdapter` interface:

- `AfricasTalkingSmsAdapter` (implemented):
  - Parses form/JSON webhook payloads (`POST /api/v1/sms/webhooks/africas-talking`)
  - Requires a configured shared-secret header (`x-sms-webhook-secret`, `x-webhook-secret`, or `Authorization: Bearer ...`) or HMAC-SHA256 header (`x-africas-talking-signature`, `x-sms-signature`); the provider/webhook caller must be configured to send one
  - Dispatches outbound confirmation/error replies via Africa's Talking REST messaging API when credentials are present
- `NoopSmsAdapter` (implemented): disables outbound calls cleanly when `SMS_PROVIDER=noop`
- Future providers (e.g. **Termii**): implement `SmsAdapter` and explicitly add provider configuration and selection. Setting an unsupported provider currently fails at startup instead of silently routing messages through Africa's Talking.

## 3. Environment Variables (No Hardcoded Secrets, Phone Numbers, or Shortcodes)

| Variable | Purpose | Default |
| --- | --- | --- |
| `SMS_PROVIDER` | Active gateway adapter (`africas_talking` or `noop`; unsupported values fail startup) | `africas_talking` |
| `SMS_WEBHOOK_SECRET` | Shared secret / HMAC key required by inbound webhook | Unset (webhook rejects if unset) |
| `SMS_RATE_LIMIT_MAX` | Max inbound SMS per sender number within window | `10` |
| `SMS_RATE_LIMIT_WINDOW_MS` | Sliding window duration in milliseconds | `60000` |
| `AFRICAS_TALKING_API_KEY` | Africa's Talking API key | Unset |
| `AFRICAS_TALKING_USERNAME` | Africa's Talking app username (`sandbox` uses AT sandbox URL) | Unset |
| `AFRICAS_TALKING_SENDER_ID` | Optional shortcode or alphanumeric sender ID (never hardcoded) | Unset |
| `AFRICAS_TALKING_BASE_URL` | Optional custom AT messaging endpoint override | Unset |

## 4. Admin-Only Simulator & Verification Scope

Admins with `sms:simulate` permission can open `/admin/sms-simulator` (backed by `POST /api/v1/sms/simulate`, `GET /api/v1/sms/logs`, `GET /api/v1/sms/config`) to inject test inbound SMS messages through the exact same parser, rate limiter, agent-PU matcher, anomaly checks, and verification queue. Simulated rows are explicitly marked `is_simulated = true`.

**Not verified without a live Africa's Talking account**:
- End-to-end delivery from real telecom shortcodes onto the webhook URL
- Production Africa's Talking outbound billing / carrier delivery receipts
- Whether the configured Africa's Talking webhook setup can attach the required shared-secret/signature header in the target account; the application rejects unauthenticated callbacks

## 5. Documented Future Work

- **WhatsApp** Cloud API / Business webhook adapter for structured captions + photo media ingestion
- **Voice** interactive hotline / DTMF fallback for low-literacy reporting
- **USSD** session state machine (`CON` / `END` menus) for offline zero-data check-ins and tallies without SMS fees
