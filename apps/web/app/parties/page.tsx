import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { Card, CardContent } from "@/components/ui/card";
import { apiFetch } from "@/lib/api";


interface Party { id: string; name: string; abbreviation: string; color: string; shortName: string }

export default async function PartiesPage() {
  const parties = (await apiFetch<Party[]>("/public/parties")) ?? [];
  return (
    <PublicShell>
      <h1 className="text-3xl font-bold text-[#06142F]">Political parties</h1>
      <p className="mt-2 text-slate-500">Political parties registered on the platform.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {parties.map((p) => (
          <Link key={p.id} href={`/parties/${p.id}`}><Card className="transition hover:shadow-md"><CardContent className="flex items-center gap-3 p-5">
            <span className="h-10 w-10 rounded" style={{ background: p.color ?? "#155EEF" }} />
            <div><div className="font-semibold text-[#06142F]">{p.name}</div><div className="text-xs text-slate-500">{p.abbreviation}</div></div>
          </CardContent></Card></Link>
        ))}
      </div>
    </PublicShell>
  );
}
