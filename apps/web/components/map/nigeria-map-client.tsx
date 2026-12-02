"use client";

import dynamic from "next/dynamic";

const NigeriaMap = dynamic(
  () => import("@/components/map/nigeria-map").then((m) => m.NigeriaMap),
  { ssr: false, loading: () => <div className="flex h-[560px] items-center justify-center rounded-xl border border-slate-200 bg-white text-sm text-slate-500">Loading map…</div> },
);

export function NigeriaMapClient({ height = 560 }: { height?: number }) {
  return <NigeriaMap height={height} />;
}
