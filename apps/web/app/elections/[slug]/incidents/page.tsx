import { PublicShell } from "@/components/layout/public-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api";


interface Incident { id: string; category: string; severity: string; status: string; claimStatus: string; title: string; description: string | null; createdAt: string }

export default async function IncidentsPage() {
  const items = (await apiFetch<Incident[]>("/public/incidents")) ?? [];
  return (
    <PublicShell>
      <h1 className="text-3xl font-bold text-[#06142F]">Incident updates</h1>
      <p className="mt-2 max-w-2xl text-slate-500">Published incidents. <strong>Allegations are clearly distinguished from verified findings.</strong> Unverified reports are never presented as established facts.</p>
      <div className="mt-6 space-y-3">
        {items.length === 0 && <p className="text-slate-500">No published incidents.</p>}
        {items.map((i) => (
          <Card key={i.id}><CardContent className="p-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{i.category.replace(/_/g, " ")}</Badge>
              <Badge variant="outline">{i.severity}</Badge>
              <Badge className={i.claimStatus === "VERIFIED" ? "bg-[#12B76A]" : i.claimStatus === "DISMISSED" ? "bg-slate-400" : "bg-[#F79009]"} variant="secondary">{i.claimStatus}</Badge>
            </div>
            <h2 className="mt-2 font-semibold text-[#06142F]">{i.title}</h2>
            {i.description && <p className="mt-1 text-sm text-slate-600">{i.description}</p>}
          </CardContent></Card>
        ))}
      </div>
    </PublicShell>
  );
}
