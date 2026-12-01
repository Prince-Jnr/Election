import { PublicShell } from "@/components/layout/public-shell";
import { Card, CardContent } from "@/components/ui/card";
import { apiFetch } from "@/lib/api";


interface Incident { id: string; category: string; severity: string; claimStatus: string; title: string; createdAt: string }

export default async function IncidentsIndex() {
  const items = (await apiFetch<Incident[]>("/public/incidents")) ?? [];
  return (
    <PublicShell>
      <h1 className="text-3xl font-bold text-[#06142F]">Incidents</h1>
      <p className="mt-2 text-slate-500">Published incident updates across Nigeria. Allegations vs verified findings are labelled.</p>
      <div className="mt-6 space-y-3">
        {items.length === 0 && <p className="text-slate-500">No published incidents.</p>}
        {items.map((i) => (
          <Card key={i.id}><CardContent className="p-4"><div className="font-medium text-[#06142F]">{i.title}</div><div className="mt-1 text-xs text-slate-500">{i.category.replace(/_/g, " ")} · {i.claimStatus} · {new Date(i.createdAt).toLocaleDateString("en-NG")}</div></CardContent></Card>
        ))}
      </div>
    </PublicShell>
  );
}
