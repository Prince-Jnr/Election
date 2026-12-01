"use client";

import { FeatureGate } from "@/components/admin/feature-gate";

export default function IntegrationsAdmin() {
  return (
    <FeatureGate feature="integrations" title="Integrations">
      <IntegrationsAdminContent />
    </FeatureGate>
  );
}

function IntegrationsAdminContent() {
  const CHANNELS = [
    { name: "WebSockets & Outbox",   status: "Active",     desc: "Real-time event streaming to web and mobile clients with polling fallback." },
    { name: "Expo / FCM / APNs Push",status: "Configured", desc: "Native Android & iOS push notifications (requires device tokens & credentials)." },
    { name: "Private Object Storage",status: "Active",     desc: "Encrypted-at-rest storage for result sheets and incident media." },
    { name: "Webhooks & SMS/Email",  status: "Ready",      desc: "Outbound webhook and notification adapter interfaces ready for provider keys." },
  ];

  return (
    <div className="space-y-6 page-fade">
      <div>
        <h1 className="text-2xl font-bold text-white">Integrations</h1>
        <p className="mt-1 text-sm text-[#4B6490]">Connected transport channels, push providers and storage backends.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {CHANNELS.map((c) => (
          <div key={c.name} className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-white">{c.name}</div>
              <span className="rounded-full bg-[#12B76A]/15 px-2.5 py-0.5 text-xs font-semibold text-[#12B76A]">{c.status}</span>
            </div>
            <p className="mt-2 text-xs text-[#4B6490] leading-relaxed">{c.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
