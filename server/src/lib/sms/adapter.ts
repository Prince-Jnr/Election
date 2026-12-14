import crypto from "node:crypto";
import type { ServerEnv } from "@ewn/config";

export interface SmsInboundPayload {
  provider: string;
  providerMessageId: string | null;
  fromPhone: string;
  to: string | null;
  text: string;
}

export interface SmsSendInput {
  to: string;
  message: string;
}

export interface SmsSendResult {
  ok: boolean;
  provider: string;
  status: "SENT" | "UNCONFIGURED" | "FAILED" | "SKIPPED_NOOP";
  providerMessageId?: string;
  error?: string;
}

export interface SmsWebhookVerifyInput {
  headers: Record<string, string | string[] | undefined>;
  rawBody?: string;
  body: Record<string, unknown>;
  sharedSecret?: string;
}

/**
 * Provider-agnostic SMS gateway interface.
 * Implement this interface to add Termii or another gateway alongside Africa's Talking.
 */
export interface SmsAdapter {
  readonly providerName: string;
  parseInboundWebhook(body: Record<string, unknown>): SmsInboundPayload | null;
  verifyWebhookSignature(input: SmsWebhookVerifyInput): { valid: boolean; reason?: string };
  sendSms(input: SmsSendInput): Promise<SmsSendResult>;
}

function headerFirst(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const val = headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0];
  return typeof val === "string" ? val : undefined;
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Africa's Talking SMS adapter (inbound webhook + outbound REST messaging).
 * Reads credentials and optional sender/shortcode exclusively from environment variables.
 * Future Termii, WhatsApp, Voice, and USSD channels follow the same adapter contract.
 */
export class AfricasTalkingSmsAdapter implements SmsAdapter {
  readonly providerName = "africas_talking";

  constructor(
    private readonly config: {
      apiKey?: string;
      username?: string;
      senderId?: string;
      baseUrl?: string;
      webhookSecret?: string;
    },
  ) {}

  parseInboundWebhook(body: Record<string, unknown>): SmsInboundPayload | null {
    const rawFrom = body.from ?? body.sender ?? body.phoneNumber;
    const rawText = body.text ?? body.message;
    if (typeof rawFrom !== "string" || typeof rawText !== "string") return null;

    const fromPhone = rawFrom.trim();
    const text = rawText.trim();
    if (!fromPhone || !text) return null;

    const providerMessageId =
      typeof body.id === "string" && body.id.trim()
        ? body.id.trim()
        : typeof body.linkId === "string" && body.linkId.trim()
          ? body.linkId.trim()
          : null;

    const to = typeof body.to === "string" && body.to.trim() ? body.to.trim() : null;

    return {
      provider: this.providerName,
      providerMessageId,
      fromPhone,
      to,
      text,
    };
  }

  verifyWebhookSignature(input: SmsWebhookVerifyInput): { valid: boolean; reason?: string } {
    const secret = input.sharedSecret ?? this.config.webhookSecret;
    if (!secret) {
      return { valid: false, reason: "SMS_WEBHOOK_SECRET is not configured" };
    }

    // 1. Direct shared-secret header (x-sms-webhook-secret / x-webhook-secret / Bearer token)
    const directSecret =
      headerFirst(input.headers, "x-sms-webhook-secret") ??
      headerFirst(input.headers, "x-webhook-secret");
    if (directSecret && constantTimeEquals(directSecret.trim(), secret)) {
      return { valid: true };
    }

    const auth = headerFirst(input.headers, "authorization");
    if (auth?.startsWith("Bearer ")) {
      const token = auth.slice(7).trim();
      if (token && constantTimeEquals(token, secret)) {
        return { valid: true };
      }
    }

    // 2. HMAC-SHA256 signature header over raw body or canonical JSON payload
    const sig =
      headerFirst(input.headers, "x-africas-talking-signature") ??
      headerFirst(input.headers, "x-sms-signature");
    if (sig) {
      const payload = input.rawBody ?? JSON.stringify(input.body ?? {});
      const expectedHex = crypto.createHmac("sha256", secret).update(payload).digest("hex");
      const expectedB64 = crypto.createHmac("sha256", secret).update(payload).digest("base64");
      const trimmedSig = sig.trim();
      if (constantTimeEquals(trimmedSig, expectedHex) || constantTimeEquals(trimmedSig, expectedB64)) {
        return { valid: true };
      }
      return { valid: false, reason: "Invalid webhook HMAC signature" };
    }

    return { valid: false, reason: "Missing webhook authentication header" };
  }

  async sendSms(input: SmsSendInput): Promise<SmsSendResult> {
    const apiKey = this.config.apiKey;
    const username = this.config.username;
    if (!apiKey || !username) {
      return {
        ok: false,
        provider: this.providerName,
        status: "UNCONFIGURED",
        error: "AFRICAS_TALKING_API_KEY and AFRICAS_TALKING_USERNAME must be configured to send live SMS",
      };
    }

    const endpoint =
      this.config.baseUrl?.replace(/\/$/, "") ||
      (username === "sandbox"
        ? "https://api.sandbox.africastalking.com/version1/messaging"
        : "https://api.africastalking.com/version1/messaging");

    const params = new URLSearchParams({
      username,
      to: input.to,
      message: input.message,
    });
    if (this.config.senderId) {
      params.set("from", this.config.senderId);
    }

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
          apiKey,
        },
        body: params.toString(),
      });
      const json = (await res.json().catch(() => null)) as {
        SMSMessageData?: {
          Recipients?: Array<{ messageId?: string; status?: string }>;
        };
      } | null;

      if (!res.ok) {
        return {
          ok: false,
          provider: this.providerName,
          status: "FAILED",
          error: `Provider HTTP ${res.status}`,
        };
      }

      const recipient = json?.SMSMessageData?.Recipients?.[0];
      return {
        ok: true,
        provider: this.providerName,
        status: "SENT",
        providerMessageId: recipient?.messageId,
      };
    } catch (err) {
      return {
        ok: false,
        provider: this.providerName,
        status: "FAILED",
        error: err instanceof Error ? err.message : "Failed to reach SMS provider",
      };
    }
  }
}

export class NoopSmsAdapter implements SmsAdapter {
  readonly providerName = "noop";

  parseInboundWebhook(body: Record<string, unknown>): SmsInboundPayload | null {
    const rawFrom = body.from ?? body.sender ?? body.phoneNumber;
    const rawText = body.text ?? body.message;
    if (typeof rawFrom !== "string" || typeof rawText !== "string") return null;
    if (!rawFrom.trim() || !rawText.trim()) return null;
    return {
      provider: this.providerName,
      providerMessageId: null,
      fromPhone: rawFrom.trim(),
      to: typeof body.to === "string" ? body.to.trim() : null,
      text: rawText.trim(),
    };
  }

  verifyWebhookSignature(input: SmsWebhookVerifyInput): { valid: boolean; reason?: string } {
    if (!input.sharedSecret) return { valid: false, reason: "SMS_WEBHOOK_SECRET is not configured" };
    const token =
      headerFirst(input.headers, "x-sms-webhook-secret") ??
      headerFirst(input.headers, "x-webhook-secret");
    return token && constantTimeEquals(token.trim(), input.sharedSecret)
      ? { valid: true }
      : { valid: false, reason: "Invalid webhook secret" };
  }

  async sendSms(): Promise<SmsSendResult> {
    return { ok: true, provider: this.providerName, status: "SKIPPED_NOOP" };
  }
}

export function createSmsAdapter(env: Pick<
  ServerEnv,
  "smsProvider" | "smsWebhookSecret" | "atApiKey" | "atUsername" | "atSenderId" | "atApiBaseUrl"
>): SmsAdapter {
  if (env.smsProvider === "noop") {
    return new NoopSmsAdapter();
  }
  // Add new providers here alongside explicit environment configuration.
  return new AfricasTalkingSmsAdapter({
    apiKey: env.atApiKey,
    username: env.atUsername,
    senderId: env.atSenderId,
    baseUrl: env.atApiBaseUrl,
    webhookSecret: env.smsWebhookSecret,
  });
}
