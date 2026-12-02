import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PublicShell } from "@/components/layout/public-shell";
import { apiFetch } from "@/lib/api";


interface PubResults {
  candidates: { candidate_id: string; full_name: string; party: string | null; votes: number }[];
  validVotes: number; invalidVotes: number; accreditedVoters: number; registeredVoters: number;
  reportingUnits: number; totalUnits: number; reportingPercentage: number | null; coverageNote: string; updatedAt: string;
}
interface Election { id: string; slug: string; name: string; }

export default async function LiveResults({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pub = await apiFetch<{ election: Election }>(`/public/elections/${slug}`);
  const election = pub?.election;
  if (!election) notFound();
  const data = (await apiFetch<PubResults>(`/public/elections/${election.id}/results`)) ?? null;

  const totalCandidateVotes = data?.candidates.reduce((a, c) => a + c.votes, 0) ?? 0;

  return (
    <PublicShell>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold text-[#06142F]">Live results</h1>
          <p className="text-slate-500">{election.name}</p>
        </div>
        <span className="rounded-full bg-[#12B76A]/10 px-3 py-1 text-xs font-medium text-[#12B76A]">
          {data?.updatedAt ? `Published only · updated ${new Date(data.updatedAt).toLocaleTimeString("en-NG")}` : "Published only"}
        </span>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Reporting units" value={`${data?.reportingUnits ?? 0} / ${data?.totalUnits ?? 0}`} />
        <Kpi label="Coverage" value={data?.reportingPercentage != null ? `${data.reportingPercentage}%` : "—"} />
        <Kpi label="Valid votes" value={(data?.validVotes ?? 0).toLocaleString("en-NG")} />
        <Kpi label="Invalid votes" value={(data?.invalidVotes ?? 0).toLocaleString("en-NG")} />
      </div>

      <Card className="mt-6">
        <CardHeader><CardTitle>Candidate vote distribution</CardTitle></CardHeader>
        <CardContent>
          <ul className="space-y-3">
            {(data?.candidates ?? []).map((c) => {
              const pct = totalCandidateVotes > 0 ? (c.votes / totalCandidateVotes) * 100 : 0;
              return (
                <li key={c.candidate_id}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[#06142F]">{c.full_name} {c.party && <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-500">{c.party}</span>}</span>
                    <span className="tabular-nums font-semibold">{c.votes.toLocaleString("en-NG")} <span className="text-slate-400">({pct.toFixed(1)}%)</span></span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#155EEF]" style={{ width: `${pct}%` }} /></div>
                </li>
              );
            })}
            {(!data || data.candidates.length === 0) && <li className="text-slate-500">No published results yet.</li>}
          </ul>
        </CardContent>
      </Card>

      <p className="mt-4 text-xs text-slate-500">{data?.coverageNote}</p>
    </PublicShell>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return <Card><CardContent className="p-5"><div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div><div className="mt-2 text-2xl font-semibold text-[#06142F]">{value}</div></CardContent></Card>;
}
