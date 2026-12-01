import { notFound } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { Card, CardContent } from "@/components/ui/card";
import { apiFetch } from "@/lib/api";


interface Party { id: string; name: string; abbreviation: string; color: string; headquarters: string | null; foundedYear: number | null }

export default async function PartyDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await apiFetch<Party | null>(`/public/parties/${id}`);
  if (!p) notFound();
  return (
    <PublicShell>
      <div className="flex items-center gap-4">
        <span className="h-14 w-14 rounded-lg" style={{ background: p.color ?? "#155EEF" }} />
        <div><h1 className="text-3xl font-bold text-[#06142F]">{p.name}</h1><div className="text-slate-500">{p.abbreviation}</div></div>
      </div>
      <Card className="mt-6"><CardContent className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Headquarters" value={p.headquarters ?? "—"} />
        <Field label="Founded" value={p.foundedYear ? String(p.foundedYear) : "—"} />
      </CardContent></Card>
      <p className="mt-4 text-xs text-slate-500">Party data is managed by platform administrators.</p>
    </PublicShell>
  );
}
function Field({ label, value }: { label: string; value: string }) { return <div><div className="text-xs uppercase tracking-wide text-slate-500">{label}</div><div className="mt-1 font-medium">{value}</div></div>; }
