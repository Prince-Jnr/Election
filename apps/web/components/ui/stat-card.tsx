import { Card, CardContent } from "@/components/ui/card";

export function StatCard({ label, value, sub, tone = "default" }: { label: string; value: string | number; sub?: string; tone?: "default" | "success" | "warning" | "danger" }) {
  const toneClass = tone === "success" ? "text-[#12B76A]" : tone === "warning" ? "text-[#F79009]" : tone === "danger" ? "text-[#F04438]" : "text-[#06142F]";
  return (
    <Card className="card">
      <CardContent className="p-5">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
        <div className={`mt-2 text-2xl font-semibold ${toneClass}`}>{value}</div>
        {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
      </CardContent>
    </Card>
  );
}
