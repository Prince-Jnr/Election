import { describe, it, expect } from "vitest";
import { hasPermission, isWithinGeographicScope, effectivePermissions, type Actor } from "@ewn/permissions";

const observer: Actor = { id: "o", roles: ["OBSERVER"], permissions: [], geographicScopes: [] };

describe("RBAC", () => {
  it("observer can submit results but not publish", () => {
    const actor = { ...observer, permissions: effectivePermissions(["OBSERVER"]) };
    expect(hasPermission(actor, "results:submit")).toBe(true);
    expect(hasPermission(actor, "results:publish")).toBe(false);
  });
  it("verification officer can review + approve", () => {
    const a = { id: "v", roles: ["VERIFICATION_OFFICER"] as const, permissions: effectivePermissions(["VERIFICATION_OFFICER"]), geographicScopes: [] };
    expect(hasPermission(a, "results:approve")).toBe(true);
  });
  it("read-only viewer cannot approve", () => {
    const a = { id: "r", roles: ["READ_ONLY_INSTITUTIONAL_VIEWER"] as const, permissions: effectivePermissions(["READ_ONLY_INSTITUTIONAL_VIEWER"]), geographicScopes: [] };
    expect(hasPermission(a, "results:approve")).toBe(false);
  });
  it("platform owner passes everything", () => {
    const a = { id: "p", roles: ["PLATFORM_OWNER"] as const, permissions: [], geographicScopes: [] };
    expect(hasPermission(a, "system:admin")).toBe(true);
  });
  it("only platform administrators can delete elections", () => {
    const owner = { id: "p", roles: ["PLATFORM_OWNER"] as const, permissions: effectivePermissions(["PLATFORM_OWNER"]), geographicScopes: [] };
    const coordinator = { id: "n", roles: ["NATIONAL_COORDINATOR"] as const, permissions: effectivePermissions(["NATIONAL_COORDINATOR"]), geographicScopes: [] };
    expect(hasPermission(owner, "elections:delete")).toBe(true);
    expect(hasPermission(coordinator, "elections:delete")).toBe(false);
  });
});

describe("geographic authorization", () => {
  it("unscoped national actor sees all", () => expect(isWithinGeographicScope({ roles: ["NATIONAL_COORDINATOR"], geographicScopes: [] }, { stateId: "x" })).toBe(true));
  it("state-scoped coordinator restricted to state", () => {
    const actor = { roles: ["STATE_COORDINATOR"] as const, geographicScopes: [{ level: "STATE" as const, stateId: "s1" }] };
    expect(isWithinGeographicScope(actor, { stateId: "s1" })).toBe(true);
    expect(isWithinGeographicScope(actor, { stateId: "s2" })).toBe(false);
  });
  it("lga-scoped restricted to lga", () => {
    const actor = { roles: ["LGA_COORDINATOR"] as const, geographicScopes: [{ level: "LGA" as const, lgaId: "l1" }] };
    expect(isWithinGeographicScope(actor, { lgaId: "l1", stateId: "s1" })).toBe(true);
    expect(isWithinGeographicScope(actor, { lgaId: "l2" })).toBe(false);
  });
});
