# Testing

## Unit + integration
```bash
pnpm test                              # all workspaces (Vitest)
pnpm --filter @ewn/domain test         # shared domain
pnpm --filter @ewn/server test         # RBAC + E2E
DATABASE_URL=postgresql://... pnpm --filter @ewn/server test   # enables DB E2E
```
- **Domain:** arithmetic validation; state machine; no input mutation.
- **RBAC + geographic authorization.**
- **E2E shared synchronization (25 D/E/F):** observer sync submit → admin queue → approve → publish → public; duplicate replay not re-applied; versioned history; correction path.

## Web
```bash
pnpm --filter @ewn/web build && pnpm --filter @ewn/web typecheck
```
(Playwright E2E scaffold in tests/; runs against web+API.)

## Mobile
```bash
pnpm --filter @ewn/mobile typecheck
pnpm --filter @ewn/mobile prebuild
```
React Native Testing Library + Detox/Maestro scaffolding; **Android** on emulator/device; **iOS** on simulator + physical device (camera/secure storage/offline/sync/push/navigation/forms/session). Offline tests: disconnect → capture → restart → reconnect → sync → server ack; no duplicates.

## Acceptance mapping
Section 25 A–H implemented in tests + E2E. Not claiming fabricated results. No dead controls.
