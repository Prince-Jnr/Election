"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { API } from "@/lib/api";

/**
 * Interactive Nigeria map (MapLibre + PostGIS-backed data).
 * Polling-unit points + geographic drill-down. Demonstration geography is labelled;
 * no official administrative boundaries are invented.
 */
export function NigeriaMap({ height = 520 }: { height?: number }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "empty" | "error">("loading");

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {},
        layers: [{ id: "bg", type: "background", paint: { "background-color": "#F4F7FC" } }],
      },
      center: [8.6753, 9.082],
      zoom: 5,
      attributionControl: false,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl(), "top-right");
    map.on("load", async () => {
      try {
        const res = await fetch(`${API}/geography/polling-units.geojson`);
        const json = await res.json();
        const data = json.ok ? json.data : { type: "FeatureCollection", features: [] };
        if (!data.features?.length) { setStatus("empty"); }
        map.addSource("polling-units", { type: "geojson", data });
        map.addLayer({
          id: "pu-points",
          type: "circle",
          source: "polling-units",
          paint: { "circle-radius": 4, "circle-color": "#155EEF", "circle-stroke-width": 1, "circle-stroke-color": "#ffffff" },
        });
        map.on("click", "pu-points", (e: { features?: { geometry: unknown; properties?: Record<string, unknown> }[] }) => {
          const f = e.features?.[0];
          if (!f) return;
          new maplibregl.Popup().setLngLat(((f.geometry as { type: string; coordinates: number[] }).coordinates) as [number, number]).setHTML(`<strong>${(f.properties?.name as string) ?? ""}</strong><br/>${(f.properties?.code as string) ?? ""}`).addTo(map);
        });
        setStatus("ready");
      } catch { setStatus("error"); }
    });
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div ref={containerRef} style={{ height }} className="w-full" />
      <div className="absolute left-3 top-3 rounded-md bg-white/90 px-2 py-1 text-xs text-slate-600 shadow">
        {status === "ready" ? "Polling units" : status === "empty" ? "No data — add geography first" : status === "error" ? "Map unavailable" : "Loading…"}
      </div>
    </div>
  );
}
