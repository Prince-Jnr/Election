import { PublicShell } from "@/components/layout/public-shell";
import { Card, CardContent } from "@/components/ui/card";
export default function Reports() {
  return (
    <PublicShell>
      <h1 className="text-3xl font-bold text-[#06142F]">Reports</h1>
      <p className="mt-2 text-slate-500">Published reports &amp; exports. Authorized users can export CSV (and PDF/Excel in production).</p>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {["Coverage report", "Verification report", "Incident analytics"].map((t) => (<Card key={t}><CardContent className="p-5 font-medium text-[#06142F]">{t}</CardContent></Card>))}
      </div>
    </PublicShell>
  );
}
