import { PublicShell } from "@/components/layout/public-shell";
export default function Faq() {
  const items = [
    ["Is this official?", "No. Monitored information is distinct from official electoral declarations. The platform monitors and publishes independently observed data; it does not replace or supersede INEC official declarations."],
    ["Are unreported polling units counted as zero?", "No. Coverage is reported separately; unreported units are not treated as zero votes."],
    ["Can I download results?", "Yes. Published results support CSV export for authorized users; public pages provide shareable URLs."],
    ["Are allegations verified?", "Incidents are labelled allegation vs verified. Unverified allegations are not presented as facts."],
    ["Is evidence public?", "No. Evidence is private by default; publication of a result does not publish underlying evidence."],
  ];
  return (
    <PublicShell>
      <h1 className="text-3xl font-bold text-[#06142F]">FAQ</h1>
      <div className="mt-6 space-y-4">
        {items.map(([q, a]) => (<div key={q} className="rounded-xl border border-slate-200 bg-white p-5"><div className="font-semibold text-[#06142F]">{q}</div><p className="mt-1 text-sm text-slate-600">{a}</p></div>))}
      </div>
    </PublicShell>
  );
}
