import { describe, expect, it } from "vitest";
import { canViewFullPhone, effectivePermissions, hasPermission } from "@ewn/permissions";
import { maskPhone, normalizePhoneE164 } from "@ewn/validation";
import { detectSubmissionAnomalies, haversineDistanceMeters } from "../services/anomaly.service";
import { parseCsvRecords } from "../services/agents.service";

describe("Polling Unit Agent RBAC & PII", () => {
  it("keeps POLLING_UNIT_AGENT separate from OBSERVER and restricts admin actions", () => {
    const agent = {
      id: "a1",
      roles: ["POLLING_UNIT_AGENT"] as const,
      permissions: effectivePermissions(["POLLING_UNIT_AGENT"]),
      geographicScopes: [],
    };
    const observer = {
      id: "o1",
      roles: ["OBSERVER"] as const,
      permissions: effectivePermissions(["OBSERVER"]),
      geographicScopes: [],
    };

    expect(hasPermission(agent, "agents:checkin")).toBe(true);
    expect(hasPermission(agent, "agents:checkpoint")).toBe(true);
    expect(hasPermission(agent, "agents:message")).toBe(true);
    expect(hasPermission(agent, "agents:panic")).toBe(true);
    expect(hasPermission(agent, "results:submit")).toBe(true);
    expect(hasPermission(agent, "results:publish")).toBe(false);
    expect(hasPermission(agent, "agents:manage")).toBe(false);
    expect(hasPermission(agent, "sms:simulate")).toBe(false);

    expect(hasPermission(observer, "agents:checkin")).toBe(false);
    expect(hasPermission(observer, "agents:panic")).toBe(false);
    expect(hasPermission(observer, "observers:self_read")).toBe(true);
  });

  it("masks personal phone numbers outside privileged admin roles", () => {
    expect(canViewFullPhone(["PLATFORM_OWNER"])).toBe(true);
    expect(canViewFullPhone(["NATIONAL_COORDINATOR"])).toBe(true);
    expect(canViewFullPhone(["ANALYST"])).toBe(false);
    expect(canViewFullPhone(["VERIFICATION_OFFICER"])).toBe(false);
    expect(canViewFullPhone(["POLLING_UNIT_AGENT"])).toBe(false);

    expect(normalizePhoneE164("0803 123 4567")).toBe("+2348031234567");
    expect(normalizePhoneE164("2348031234567")).toBe("+2348031234567");
    expect(normalizePhoneE164("+14155552671")).toBe("+14155552671");
    expect(normalizePhoneE164("bad-phone")).toBeNull();
    expect(maskPhone("+2348031234567")).toBe("***4567");
  });
});

describe("Agent anomaly detection", () => {
  it("flags GPS coordinates far from polling unit and ignores nearby GPS", () => {
    const pu = { lat: 6.5244, lng: 3.3792 };
    const nearby = { lat: 6.5246, lng: 3.3794 };
    const far = { lat: 6.6000, lng: 3.4500 };

    expect(haversineDistanceMeters(pu.lat, pu.lng, nearby.lat, nearby.lng)).toBeLessThan(100);

    const clean = detectSubmissionAnomalies({
      puCoords: pu,
      submittedCoords: nearby,
      submittedAt: new Date("2026-12-14T10:00:00Z"),
      maxDistanceMeters: 500,
    });
    expect(clean.anomalies).toHaveLength(0);

    const flagged = detectSubmissionAnomalies({
      puCoords: pu,
      submittedCoords: far,
      submittedAt: new Date("2026-12-14T10:00:00Z"),
      maxDistanceMeters: 500,
    });
    expect(flagged.anomalies.map((a) => a.flagType)).toContain("GPS_FAR_FROM_PU");
  });

  it("flags photo timestamp mismatch beyond allowed skew", () => {
    const out = detectSubmissionAnomalies({
      submittedAt: new Date("2026-12-14T15:00:00Z"),
      photoTimestamps: [new Date("2026-12-14T11:30:00Z")],
      maxPhotoSkewMinutes: 60,
    });
    expect(out.anomalies).toHaveLength(1);
    expect(out.anomalies[0]?.flagType).toBe("PHOTO_TIMESTAMP_MISMATCH");
  });
});

describe("CSV bulk import parser", () => {
  it("parses quoted and unquoted CSV rows cleanly", () => {
    const rows = parseCsvRecords(
      'fullName,phone,pollingUnitCode,notes\n"Amina, Bello",08031234567,LA/IKJ/01/001,"Ward A"\nMusa Yusuf,+2348099998888,TA/JAL/03/022,Morning shift',
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      fullName: "Amina, Bello",
      phone: "08031234567",
      pollingUnitCode: "LA/IKJ/01/001",
      notes: "Ward A",
    });
    expect(rows[1]?.pollingUnitCode).toBe("TA/JAL/03/022");
  });
});
