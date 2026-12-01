import { notFound } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { Card, CardContent } from "@/components/ui/card";
import { apiFetch } from "@/lib/api";


interface CandidateData { candidate: { id: string; fullName: string; bio: string | null; photoUrl: string | null; gender: string | null; isDemo: boolean }; party: { name: string; abbreviation: string; color: string } | null }

export default async function CandidateDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await apiFetch<CandidateData | null>(`/public/candidates/${id}`);
  if (!data?.candidate) notFound();
  const c = data.candidate;
  return (
    <PublicShell>
      <div className="flex items-center gap-4">
        <div className="grid h-16 w-16 place-items-center rounded-full bg-[#155EEF] text-xl font-bold text-white">{c.fullName.slice(0, 1)}</div>
        <div><h1 className="text-3xl font-bold text-[#06142F]">{c.fullName}</h1>{data.party && <div className="mt-1"><span className="rounded px-2 py-0.5 text-xs text-white" style={{ background: data.party.color ?? "#155EEF" }}>{data.party.name}</span></div>}</div>
      </div>
      <Card className="mt-6"><CardContent className="p-5"><p className="text-slate-600">{c.bio ?? "No biography provided."}</p></CardContent></Card>
      {c.isDemo && <p className="mt-4 text-xs text-amber-700">Simulated demonstration candidate — not a real person.</p>}
    </PublicShell>
  );
}
