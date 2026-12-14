import { Router } from "express";
import { loadServerEnv } from "@ewn/config";
import { smsSimulatorSchema } from "@ewn/contracts";
import { unauthorized, badRequest } from "../lib/errors";
import { asyncHandler, authenticate, ok, requirePermission } from "../lib/http";
import { createSmsAdapter } from "../lib/sms/adapter";
import { listSmsInboundLogs, processInboundSms } from "../services/sms.service";

export const smsRouter = Router();

/**
 * Inbound SMS gateway webhook (Africa's Talking / compatible providers).
 * Authenticated by shared secret or HMAC signature from SMS_WEBHOOK_SECRET, never session cookies.
 */
smsRouter.post(
  "/webhooks/africas-talking",
  asyncHandler(async (req, res) => {
    const env = loadServerEnv();
    const adapter = createSmsAdapter(env);

    const verification = adapter.verifyWebhookSignature({
      headers: req.headers,
      rawBody: (req as typeof req & { rawBody?: string }).rawBody,
      body: (req.body ?? {}) as Record<string, unknown>,
      sharedSecret: env.smsWebhookSecret,
    });
    if (!verification.valid) {
      throw unauthorized(verification.reason ?? "Webhook verification failed");
    }

    const inbound = adapter.parseInboundWebhook((req.body ?? {}) as Record<string, unknown>);
    if (!inbound) {
      throw badRequest("Webhook body missing required 'from' or 'text' fields");
    }

    const outcome = await processInboundSms({
      fromPhone: inbound.fromPhone,
      text: inbound.text,
      provider: inbound.provider,
      providerMessageId: inbound.providerMessageId,
      isSimulated: false,
      sendReply: true,
      adapter,
      env,
    });

    ok(res, outcome);
  }),
);

/** Non-secret SMS configuration & channel readiness summary for admin control room. */
smsRouter.get(
  "/config",
  authenticate,
  requirePermission("sms:simulate"),
  asyncHandler(async (_req, res) => {
    const env = loadServerEnv();
    ok(res, {
      provider: env.smsProvider,
      webhookSecretConfigured: Boolean(env.smsWebhookSecret),
      africasTalkingConfigured: Boolean(env.atApiKey && env.atUsername),
      senderIdConfigured: Boolean(env.atSenderId),
      rateLimitMax: env.smsRateLimitMax,
      rateLimitWindowMs: env.smsRateLimitWindowMs,
      envVarNames: [
        "SMS_PROVIDER",
        "SMS_WEBHOOK_SECRET",
        "SMS_RATE_LIMIT_MAX",
        "SMS_RATE_LIMIT_WINDOW_MS",
        "AFRICAS_TALKING_API_KEY",
        "AFRICAS_TALKING_USERNAME",
        "AFRICAS_TALKING_SENDER_ID",
        "AFRICAS_TALKING_BASE_URL",
      ],
      futureChannels: ["WhatsApp", "Voice", "USSD"],
    });
  }),
);

/** Audit log of inbound SMS messages & simulations. */
smsRouter.get(
  "/logs",
  authenticate,
  requirePermission("sms:simulate"),
  asyncHandler(async (req, res) => {
    const limit = Number(req.query.limit ?? 50);
    const logs = await listSmsInboundLogs(req.actor!, Number.isFinite(limit) ? limit : 50);
    ok(res, logs);
  }),
);

/** Admin-only SMS simulator: injects fake inbound SMS through the exact same parser & pipeline. */
smsRouter.post(
  "/simulate",
  authenticate,
  requirePermission("sms:simulate"),
  asyncHandler(async (req, res) => {
    const input = smsSimulatorSchema.parse(req.body);
    const outcome = await processInboundSms({
      fromPhone: input.fromPhone,
      text: input.text,
      provider: input.provider ?? "simulator",
      isSimulated: true,
      sendReply: input.sendReply,
      actorForAudit: req.actor!,
    });
    ok(res, outcome);
  }),
);
