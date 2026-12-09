"use client";

import Link from "next/link";
import { ADMIN_FEATURES, type AdminFeatureKey } from "@/lib/admin-features";
import { isAdminDemoModeEnabled } from "@/lib/admin-demo-data";

export function FeatureGate({
  feature,
  title,
  children,
}: {
  feature: AdminFeatureKey;
  title: string;
  children: React.ReactNode;
}) {
  if (!ADMIN_FEATURES[feature] && !isAdminDemoModeEnabled()) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6 page-fade">
        <div className="max-w-md rounded-2xl border border-[#1B2C52] bg-[#0B1B3A] p-8 text-center space-y-3">
          <h1 className="text-xl font-bold text-white">{title}</h1>
          <p className="text-sm text-[#9FB0CE]">
            This page is currently hidden for future addition. Flip{" "}
            <code className="text-[#22C7E8]">{feature}: true</code> in{" "}
            <code className="text-[#22C7E8]">apps/web/lib/admin-features.ts</code>{" "}
            whenever you want to bring it back.
          </p>
          <div className="pt-2">
            <Link
              href="/admin"
              className="inline-block rounded-lg bg-[#155EEF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] transition-colors"
            >
              Back to Command Center
            </Link>
          </div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
