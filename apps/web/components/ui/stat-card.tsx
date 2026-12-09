import { Card, CardContent } from "@/components/ui/card";

export function StatCard({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: "default" | "success" | "warning" | "danger";
}) {
  const toneClass =
    tone === "success"
      ? "text-verified"
      : tone === "warning"
        ? "text-review"
        : tone === "danger"
          ? "text-failed"
          : "text-ink";
  return (
    <Card className="card">
      <CardContent className="px-card-x py-card-y">
        <div className="text-[11px] font-normal text-mut">{label}</div>
        <div className={`mt-0.5 text-[22px] font-medium tracking-tight tabular-nums ${toneClass}`}>{value}</div>
        {sub && <div className="mt-1 text-[11px] text-mut">{sub}</div>}
      </CardContent>
    </Card>
  );
}
