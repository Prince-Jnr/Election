import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PublicShell } from "@/components/layout/public-shell";
import { apiFetch } from "@/lib/api";


interface ElectionData { election: { id: string; name: string; status: string; type: string; electionDate: string | null; description: string | null; isDemo: boolean; slug: string }; parties: { id: string; name: string; abbreviation: string; color: string }[] }

export default async function ElectionOverview({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await apiFetch<ElectionData>(`/public/elections/${slug}`);
  if (!data?.election) notFound();
  const e = data.election;
  return (
    <PublicShell>
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant="secondary">{e.type}</Badge>
        <Badge variant="secondary">{e.status}</Badge>
        {e.isDemo && <Badge className="bg-amber-100 text-amber-800" variant="secondary">SIMULATED</Badge>}
      </div>
      <h1 className="mt-3 text-3xl font-bold text-[#06142F]">{e.name}</h1>
      {e.electionDate && <p className="mt-1 text-slate-500">{new Date(e.electionDate).toLocaleDateString("en-NG", { dateStyle: "long" })}</p>}
      {e.description && <p className="mt-3 max-w-2xl text-slate-600">{e.description}</p>}
      <div className="mt-6 flex gap-3">
        <Link href={`/elections/${slug}/results`} className="rounded-md bg-[#155EEF] px-4 py-2 text-sm font-medium text-white hover:bg-[#2878FF]">Live results</Link>
        <Link href={`/elections/${slug}/map`} className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-white">Interactive map</Link>
        <Link href={`/elections/${slug}/incidents`} className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-white">Incident updates</Link>
      </div>

      <h2 className="mt-10 text-xl font-semibold text-[#06142F]">Participating parties</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {data.parties.map((p) => (
          <Card key={p.id}><CardContent className="flex items-center gap-3 p-4">
            <span className="h-8 w-8 rounded" style={{ background: p.color ?? "#155EEF" }} />
            <div><div className="font-medium text-[#06142F]">{p.name}</div><div className="text-xs text-slate-500">{p.abbreviation}</div></div>
          </CardContent></Card>
        ))}
      </div>
    </PublicShell>
  );
}
