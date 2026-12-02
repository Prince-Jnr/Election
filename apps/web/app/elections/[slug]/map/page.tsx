import { PublicShell } from "@/components/layout/public-shell";
import { NigeriaMapClient } from "@/components/map/nigeria-map-client";

export default async function MapPage({ params }: { params: Promise<{ slug: string }> }) {
  await params;
  return (
    <PublicShell>
      <h1 className="text-3xl font-bold text-[#06142F]">Interactive Nigeria map</h1>
      <p className="mt-2 max-w-2xl text-slate-500">Geographic drill-down: Nigeria → State → LGA → Ward → Polling Unit. MapLibre + PostGIS. Filter by state, LGA, ward and polling unit.</p>
      <div className="mt-6"><NigeriaMapClient height={560} /></div>
    </PublicShell>
  );
}
