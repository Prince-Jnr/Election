"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { API } from "@/lib/api";

export type PuOperationalStatus =
  | "NO_AGENT"
  | "CHECKED_IN"
  | "VOTING"
  | "COUNTING"
  | "RESULT_RECEIVED"
  | "INCIDENT";

export interface PuStatusPoint {
  pollingUnitId: string;
  code: string;
  name: string;
  lat: number | null;
  lng: number | null;
  hasAgent: boolean;
  checkedIn: boolean;
  status: PuOperationalStatus;
}

export const PU_STATUS_META: Record<
  PuOperationalStatus,
  { label: string; color: string; bgClass: string; textClass: string }
> = {
  NO_AGENT: {
    label: "No agent",
    color: "#9CA3AF",
    bgClass: "bg-[#F1F1F1]",
    textClass: "text-[#636369]",
  },
  CHECKED_IN: {
    label: "Checked in",
    color: "#7BC47F",
    bgClass: "bg-brand-tint",
    textClass: "text-brand",
  },
  VOTING: {
    label: "Voting",
    color: "#E2A03F",
    bgClass: "bg-[#FDF3E3]",
    textClass: "text-review",
  },
  COUNTING: {
    label: "Counting",
    color: "#D9822B",
    bgClass: "bg-[#FBF0E4]",
    textClass: "text-flagged",
  },
  RESULT_RECEIVED: {
    label: "Result received",
    color: "#2E9B3E",
    bgClass: "bg-brand-tint",
    textClass: "text-brand",
  },
  INCIDENT: {
    label: "Incident",
    color: "#C4504B",
    bgClass: "bg-[#FAECEB]",
    textClass: "text-failed",
  },
};

type PuFeatureCollection = {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    geometry: { type: "Point"; coordinates: [number, number] };
    properties: {
      pollingUnitId: string;
      code: string;
      name: string;
      status: PuOperationalStatus;
      statusLabel: string;
      hasAgent: boolean;
      checkedIn: boolean;
    };
  }>;
};

function toFeatureCollection(points: PuStatusPoint[]): PuFeatureCollection {
  return {
    type: "FeatureCollection",
    features: points
      .filter((p) => typeof p.lat === "number" && typeof p.lng === "number" && Number.isFinite(p.lat) && Number.isFinite(p.lng))
      .map((p) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [p.lng as number, p.lat as number] },
        properties: {
          pollingUnitId: p.pollingUnitId,
          code: p.code,
          name: p.name,
          status: p.status,
          statusLabel: PU_STATUS_META[p.status]?.label ?? p.status,
          hasAgent: p.hasAgent,
          checkedIn: p.checkedIn,
        },
      })),
  };
}

export function NigeriaMap({
  height = 520,
  puStatuses,
}: {
  height?: number;
  puStatuses?: PuStatusPoint[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const featureCollection = useMemo(
    () => (puStatuses ? toFeatureCollection(puStatuses) : null),
    [puStatuses],
  );

  useEffect(() => {
    if (!ref.current) return;
    let map: maplibregl.Map;
    try {
      maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
      map = new maplibregl.Map({
        container: ref.current,
        style: {
          version: 8,
          sources: {},
          layers: [{ id: "bg", type: "background", paint: { "background-color": "#F4F4F4" } }],
        },
        center: [8.6753, 9.082],
        zoom: 5.2,
        attributionControl: false,
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      map.on("load", () => {
        const initialData = (featureCollection ??
          `${API}/geography/polling-units.geojson`) as string;
        map.addSource("polling-units", { type: "geojson", data: initialData });
        map.addLayer({
          id: "pu-points",
          type: "circle",
          source: "polling-units",
          paint: {
            "circle-radius": [
              "match",
              ["coalesce", ["get", "status"], ""],
              "INCIDENT",
              7,
              "RESULT_RECEIVED",
              6,
              "COUNTING",
              5.5,
              "VOTING",
              5.5,
              "CHECKED_IN",
              5.5,
              4.5,
            ],
            "circle-color": [
              "match",
              ["coalesce", ["get", "status"], ""],
              "INCIDENT",
              PU_STATUS_META.INCIDENT.color,
              "RESULT_RECEIVED",
              PU_STATUS_META.RESULT_RECEIVED.color,
              "COUNTING",
              PU_STATUS_META.COUNTING.color,
              "VOTING",
              PU_STATUS_META.VOTING.color,
              "CHECKED_IN",
              PU_STATUS_META.CHECKED_IN.color,
              "NO_AGENT",
              PU_STATUS_META.NO_AGENT.color,
              "#2E9B3E",
            ],
            "circle-stroke-width": 1.5,
            "circle-stroke-color": "#FFFFFF",
          },
        });
        map.on("mouseenter", "pu-points", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "pu-points", () => {
          map.getCanvas().style.cursor = "";
        });
        map.on("click", "pu-points", (ev) => {
          const feature = ev.features?.[0];
          if (!feature || feature.geometry.type !== "Point") return;
          const props = feature.properties ?? {};
          const coords = feature.geometry.coordinates as [number, number];
          const wrap = document.createElement("div");
          wrap.className = "text-[11px] leading-snug text-[#1D1D1F]";
          const title = document.createElement("div");
          title.className = "font-semibold";
          title.textContent = String(props.name ?? "Polling unit");
          const meta = document.createElement("div");
          meta.className = "text-[#8C8C92]";
          meta.textContent = `${String(props.code ?? "")}${props.statusLabel ? ` · ${String(props.statusLabel)}` : ""}`;
          wrap.append(title, meta);
          new maplibregl.Popup({ offset: 10, closeButton: false })
            .setLngLat(coords)
            .setDOMContent(wrap)
            .addTo(map);
        });
        mapRef.current = map;
        setMapReady(true);
      });
    } catch {
      queueMicrotask(() => setError("Map renderer unavailable"));
      return;
    }
    return () => {
      mapRef.current = null;
      setMapReady(false);
      map?.remove();
    };
    // Initial style/layer setup runs once on mount; live PU statuses update via source.setData below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !featureCollection) return;
    const src = mapRef.current.getSource("polling-units") as maplibregl.GeoJSONSource | undefined;
    src?.setData(featureCollection as unknown as Parameters<maplibregl.GeoJSONSource["setData"]>[0]);
  }, [mapReady, featureCollection]);

  if (error) {
    return (
      <div
        className="flex items-center justify-center rounded-[12px] border border-line bg-subtle text-[12px] text-mut"
        style={{ height }}
      >
        {error}
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden rounded-[12px] border border-line bg-subtle" style={{ height }}>
      <div ref={ref} className="h-full w-full" />
      {puStatuses && (
        <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-1.5 rounded-[10px] border border-line bg-card/95 px-2.5 py-1.5 text-[11px] text-ink">
          {(Object.keys(PU_STATUS_META) as PuOperationalStatus[]).map((key) => {
            const m = PU_STATUS_META[key];
            return (
              <span key={key} className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color }} aria-hidden="true" />
                <span>{m.label}</span>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
