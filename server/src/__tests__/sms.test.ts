import crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadServerEnv } from "@ewn/config";
import { AfricasTalkingSmsAdapter } from "../lib/sms/adapter";
import { parseSmsCommand } from "../lib/sms/parser";
import { checkSmsRateLimit, resetSmsRateLimit } from "../lib/sms/rate-limit";

afterEach(() => {
  resetSmsRateLimit();
  vi.restoreAllMocks();
});

describe("parseSmsCommand", () => {
  it("parses space-separated RES tally with optional ACC and INV", () => {
    const parsed = parseSmsCommand("RES LA-01-004 APC 140 PDP 88 LP 22 ACC 260 INV 10");
    expect(parsed).toEqual({
      ok: true,
      command: "RES",
      puCode: "LA-01-004",
      partyVotes: [
        { partyAbbreviation: "APC", votes: 140 },
        { partyAbbreviation: "PDP", votes: 88 },
        { partyAbbreviation: "LP", votes: 22 },
      ],
      accreditedVoters: 260,
      invalidVotes: 10,
      rejectedBallots: 0,
      registeredVoters: undefined,
    });
  });

  it("parses PARTY:COUNT and PARTY=COUNT shorthand in RES", () => {
    const parsed = parseSmsCommand("res pu-99 apc=45 pdp:30");
    expect(parsed.ok).toBe(true);
    if (parsed.ok && parsed.command === "RES") {
      expect(parsed.puCode).toBe("PU-99");
      expect(parsed.partyVotes).toEqual([
        { partyAbbreviation: "APC", votes: 45 },
        { partyAbbreviation: "PDP", votes: 30 },
      ]);
    }
  });

  it("parses INC with severity and free-text notes", () => {
    const parsed = parseSmsCommand("INC TA-02-001 VIOLENCE CRITICAL Armed disruption at gate");
    expect(parsed).toEqual({
      ok: true,
      command: "INC",
      puCode: "TA-02-001",
      category: "VIOLENCE",
      severity: "CRITICAL",
      description: "Armed disruption at gate",
      isPanic: true,
    });
  });

  it("parses CHK check-in, check-out, and checkpoints", () => {
    expect(parseSmsCommand("CHK PU-01")).toEqual({
      ok: true,
      command: "CHK",
      puCode: "PU-01",
      action: "CHECK_IN",
    });
    expect(parseSmsCommand("CHK PU-01 OUT")).toEqual({
      ok: true,
      command: "CHK",
      puCode: "PU-01",
      action: "CHECK_OUT",
    });
    expect(parseSmsCommand("CHK PU-01 VOTING")).toEqual({
      ok: true,
      command: "CHK",
      puCode: "PU-01",
      action: "CHECKPOINT",
      checkpointType: "VOTING_STARTED",
    });
  });

  it("parses MSG and PANIC safely", () => {
    const msg = parseSmsCommand("MSG PU-01 Materials arrived intact");
    expect(msg).toEqual({
      ok: true,
      command: "MSG",
      puCode: "PU-01",
      body: "Materials arrived intact",
      isPanic: false,
    });

    const panic = parseSmsCommand("PANIC PU-01");
    expect(panic).toEqual({
      ok: true,
      command: "PANIC",
      puCode: "PU-01",
      body: "URGENT PANIC ALERT reported via SMS at PU-01",
      isPanic: true,
    });
  });

  it("rejects malformed, negative, duplicate-party, and empty messages without crashing", () => {
    expect(parseSmsCommand("")).toMatchObject({ ok: false, command: null });
    expect(parseSmsCommand("RES PU-01 APC -5")).toMatchObject({ ok: false, command: "RES" });
    expect(parseSmsCommand("RES PU-01 APC 10 APC 20")).toMatchObject({ ok: false, command: "RES" });
    expect(parseSmsCommand("RES PU-01 APC notanumber")).toMatchObject({ ok: false, command: "RES" });
    expect(parseSmsCommand("INC PU-01 UNKNOWN_CAT")).toMatchObject({ ok: false, command: "INC" });
    expect(parseSmsCommand("MSG PU-01")).toMatchObject({ ok: false, command: "MSG" });
    expect(parseSmsCommand("HELLO WORLD")).toMatchObject({ ok: false, command: "HELLO" });
  });
});

describe("AfricasTalkingSmsAdapter", () => {
  const adapter = new AfricasTalkingSmsAdapter({
    webhookSecret: "test-shared-secret-value",
  });

  it("parses Africa's Talking inbound payload and rejects incomplete payloads", () => {
    expect(
      adapter.parseInboundWebhook({
        from: "+2348000000001",
        to: "38123",
        text: "CHK PU-01",
        id: "ATXid_123",
      }),
    ).toEqual({
      provider: "africas_talking",
      providerMessageId: "ATXid_123",
      fromPhone: "+2348000000001",
      to: "38123",
      text: "CHK PU-01",
    });

    expect(adapter.parseInboundWebhook({ from: "+2348000000001" })).toBeNull();
  });

  it("verifies shared secret header and HMAC-SHA256 signature and rejects unauthorized requests", () => {
    expect(
      adapter.verifyWebhookSignature({
        headers: { "x-sms-webhook-secret": "test-shared-secret-value" },
        body: {},
      }),
    ).toEqual({ valid: true });

    const rawBody = "from=%2B2348000000001&text=CHK+PU-01";
    const sig = crypto.createHmac("sha256", "test-shared-secret-value").update(rawBody).digest("hex");
    expect(
      adapter.verifyWebhookSignature({
        headers: { "x-africas-talking-signature": sig },
        rawBody,
        body: { from: "+2348000000001", text: "CHK PU-01" },
      }),
    ).toEqual({ valid: true });

    expect(
      adapter.verifyWebhookSignature({
        headers: { "x-sms-webhook-secret": "wrong-secret" },
        body: {},
      }).valid,
    ).toBe(false);

    expect(
      adapter.verifyWebhookSignature({
        headers: {},
        body: {},
      }).valid,
    ).toBe(false);
  });

  it("returns UNCONFIGURED when Africa's Talking env keys are missing and sends when present", async () => {
    const unconfigured = await adapter.sendSms({ to: "+2348000000001", message: "ok" });
    expect(unconfigured).toMatchObject({ ok: false, status: "UNCONFIGURED" });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        SMSMessageData: { Recipients: [{ messageId: "ATXid_out_1", status: "Success" }] },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const configured = new AfricasTalkingSmsAdapter({
      apiKey: "at-test-key",
      username: "sandbox",
    });
    const sent = await configured.sendSms({ to: "+2348000000001", message: "SEMS confirmed" });
    expect(sent).toEqual({
      ok: true,
      provider: "africas_talking",
      status: "SENT",
      providerMessageId: "ATXid_out_1",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe("https://api.sandbox.africastalking.com/version1/messaging");
  });
});

describe("checkSmsRateLimit", () => {
  it("enforces per-number sliding window limit", () => {
    const phone = "+2348000000099";
    const r1 = checkSmsRateLimit(phone, { max: 2, windowMs: 10_000, nowMs: 1_000 });
    const r2 = checkSmsRateLimit(phone, { max: 2, windowMs: 10_000, nowMs: 2_000 });
    const r3 = checkSmsRateLimit(phone, { max: 2, windowMs: 10_000, nowMs: 3_000 });
    const r4 = checkSmsRateLimit(phone, { max: 2, windowMs: 10_000, nowMs: 12_000 });

    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
    expect(r4.allowed).toBe(true);
  });
});

describe("SMS environment configuration", () => {
  it("rejects unsupported providers instead of silently selecting Africa's Talking", () => {
    expect(() => loadServerEnv({ NODE_ENV: "test", SMS_PROVIDER: "termii" })).toThrow(
      "Unsupported SMS_PROVIDER 'termii'",
    );
    expect(loadServerEnv({ NODE_ENV: "test", SMS_PROVIDER: "noop" }).smsProvider).toBe("noop");
  });
});
