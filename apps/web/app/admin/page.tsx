"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { adminFetch } from "@/lib/admin-api";

interface Dashboard {
  totalPollingUnits: number;
  reportingPollingUnits: number;
  pendingPollingUnits: number;
  validatedSubmissions: number;
  pendingSubmissions: number;
  reportingPercentage: number | null;
}

type Scope = "National" | "Lagos" | "Kano" | "FCT";
type Filter = "All" | "Recent" | "Needs review" | "Flagged" | "Failed";

const DEMO_ROWS = [
  { id: "PU 72-40-100", votes: 614, observer: "Chidi Okoro", verifier: "Halima S.", time: "13:39", issues: 0, note: "Late submission, needs confirmation.", lga: "Nassarawa" },
  { id: "PU 13-13-101", votes: 227, observer: "Amina Bello", verifier: "Halima S.", time: "9:51", issues: 2, note: "Ballots cast exceed accredited voters.", lga: "Nassarawa" },
  { id: "PU 10-77-102", votes: 628, observer: "Musa Yusuf", verifier: "Halima S.", time: "9:17", issues: 3, note: "Accredited voters exceed registered voters.", lga: "Bwari" },
  { id: "PU 32-30-103", votes: 224, observer: "Ngozi Eze", verifier: "Halima S.", time: "15:40", issues: 0, note: "Awaiting second review.", lga: "Gwale" },
];

function initials(name: string) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2);
}

function Donut({ reported, values }: { reported: number; values: number[] }) {
  const colors = ["#2E9B3E", "#E2A03F", "#D9822B", "#C4504B"];
  const labels = ["Verified", "Under review", "Flagged", "Failed"];
  const circumference = 276.46;
  const offsets = values.map((_, index) =>
    values.slice(0, index).reduce((total, value) => total + (reported > 0 ? (value / reported) * circumference : 0), 0),
  );

  return (
    <div className="flex h-[150px] items-center gap-3.5">
      <svg viewBox="0 0 120 120" className="h-[132px] w-[132px] shrink-0" role="img" aria-label="Submission status split">
        {values.map((value, index) => {
          const length = reported > 0 ? (value / reported) * circumference : 0;
          const segment = (
            <circle
              key={labels[index]}
              cx="60"
              cy="60"
              r="44"
              fill="none"
              stroke={colors[index]}
              strokeWidth="12"
              strokeDasharray={`${Math.max(length - 1.5, 0)} ${circumference - Math.max(length - 1.5, 0)}`}
              strokeDashoffset={-offsets[index]}
              transform="rotate(-90 60 60)"
            />
          );
          return segment;
        })}
        <text x="60" y="57" textAnchor="middle" fill="#8C8C92" fontSize="9">Reported</text>
        <text x="60" y="73" textAnchor="middle" fill="#1D1D1F" fontSize="18" fontWeight="500">{reported.toLocaleString()}</text>
      </svg>
      <div className="grid gap-2.5">
        {values.map((value, index) => (
          <div key={labels[index]} className="flex items-start gap-2">
            <i className="mt-0.5 h-[26px] w-[3px] rounded-sm" style={{ background: colors[index] }} />
            <span className="text-[11px] leading-tight text-mut">
              <b className="block text-[12px] font-semibold text-ink">{reported ? Math.round((value / reported) * 100) : 0}%</b>
              {labels[index]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LineChart() {
  const current = [45, 75, 145, 220, 235, 205, 222, 190, 185, 170, 185, 180, 145, 105, 82, 45];
  const previous = [24, 40, 75, 95, 115, 160, 190, 145, 120, 115, 108, 135, 118, 95, 78, 50];
  const w = 520;
  const h = 190;
  const left = 34;
  const bottom = 22;
  const top = 8;
  const max = 300;
  const x = (i: number) => left + i * (w - left - 6) / (current.length - 1);
  const y = (value: number) => top + (h - top - bottom) * (1 - value / max);
  const smoothPath = (values: number[]) => {
    const points = values.map((value, i) => [x(i), y(value)]);
    if (!points.length) return "";
    let d = `M${points[0][0]},${points[0][1]}`;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i - 1] ?? points[i];
      const b = points[i];
      const c = points[i + 1];
      const e = points[i + 2] ?? c;
      d += ` C${b[0] + (c[0] - a[0]) / 7},${b[1] + (c[1] - a[1]) / 7} ${c[0] - (e[0] - b[0]) / 7},${c[1] - (e[1] - b[1]) / 7} ${c[0]},${c[1]}`;
    }
    return d;
  };

  return (
    <svg viewBox="0 0 520 190" className="block w-full overflow-visible" role="img" aria-label="Results received per hour">
      {[0, 75, 150, 225, 300].map((value) => (
        <g key={value}>
          <line x1={left} x2={w - 6} y1={y(value)} y2={y(value)} stroke="#EFEFEF" />
          <text x="0" y={y(value) + 3} fill="#8C8C92" fontSize="9">{value}</text>
        </g>
      ))}
      {[0, 3, 6, 9, 12, 15].map((i) => (
        <text key={i} x={x(i)} y={h - 6} fill="#8C8C92" fontSize="9" textAnchor="middle">{`${7 + i}:00`}</text>
      ))}
      <path d={smoothPath(previous)} fill="none" stroke="#D2D2D6" strokeWidth="2" />
      <path d={smoothPath(current)} fill="none" stroke="#2E9B3E" strokeWidth="2" />
    </svg>
  );
}

function BarChart() {
  const values = [70, 112, 105, 116, 75, 153, 125];
  const w = 400;
  const h = 190;
  const left = 30;
  const bottom = 22;
  const top = 8;
  const max = 180;
  const width = (w - left) / values.length;
  const y = (value: number) => top + (h - top - bottom) * (1 - value / max);

  return (
    <svg viewBox="0 0 400 190" className="block w-full" role="img" aria-label="Verified results per day">
      {[0, 45, 90, 135, 180].map((value) => (
        <g key={value}>
          <line x1={left} x2={w} y1={y(value)} y2={y(value)} stroke="#EFEFEF" />
          <text x="0" y={y(value) + 3} fill="#8C8C92" fontSize="9">{value}</text>
        </g>
      ))}
      {values.map((value, i) => {
        const x = left + i * width + width * 0.18;
        const barHeight = h - bottom - y(value);
        return (
          <g key={i}>
            <rect x={x} y={y(value)} width={width * 0.64} height={barHeight} rx="3" fill={i === 5 ? "#2E9B3E" : "#E4E4E6"} />
            <text x={x + width * 0.32} y={h - 6} fill="#8C8C92" fontSize="9" textAnchor="middle">Day {i + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function CommandCenter() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [scope, setScope] = useState<Scope>("National");
  const [mode, setMode] = useState<"numbers" | "percent">("numbers");
  const [period, setPeriod] = useState(1);
  const [filter, setFilter] = useState<Filter>("All");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    adminFetch<Dashboard>("/analytics/dashboard").then((data) => {
      if (!active) return;
      setDashboard(data);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const values = useMemo(() => {
    const reported = dashboard?.reportingPollingUnits ?? 842;
    const verified = dashboard?.validatedSubmissions ?? 522;
    const underReview = 265;
    const flagged = 34;
    const failed = dashboard ? Math.max(reported - verified - underReview - flagged, 0) : 21;
    return [verified, underReview, flagged, failed];
  }, [dashboard]);

  const reported = dashboard?.reportingPollingUnits ?? 842;
  const kpis = [
    ["Units reported", reported, 351, "good"],
    ["Verified", dashboard?.validatedSubmissions ?? 522, 42, "good"],
    ["Under review", 265, 16, "bad"],
    ["Flagged", 34, 24, "bad"],
    ["Validation failed", dashboard ? Math.max(reported - values[0] - values[1] - values[2], 0) : 21, 2, "bad"],
    ["Open incidents", 5, 1, "bad"],
  ] as const;

  const visibleRows = DEMO_ROWS.filter((row) => {
    if (filter === "All" || filter === "Recent") return true;
    if (filter === "Needs review") return row.issues > 0;
    if (filter === "Flagged") return row.issues === 2;
    if (filter === "Failed") return row.issues >= 3;
    return true;
  });

  const toggleRow = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const periodLabel = ["Day −1", "Election day", "Day +1", "Day +2"][period];

  return (
    <div className="ops-dashboard min-w-0">
      <div className="mb-3 flex items-center gap-2.5">
        <div className="flex flex-1 gap-[18px] overflow-x-auto">
          {(["National", "Lagos", "Kano", "FCT"] as Scope[]).map((item) => (
            <button
              key={item}
              onClick={() => setScope(item)}
              className={`border-b-2 px-0.5 py-2 whitespace-nowrap ${scope === item ? "border-ink font-medium text-ink" : "border-transparent text-mut"}`}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="flex rounded-[10px] bg-white p-[3px]">
          {(["numbers", "percent"] as const).map((item) => (
            <button
              key={item}
              onClick={() => setMode(item)}
              className={`rounded-[7px] px-3 py-[5px] text-[12px] ${mode === item ? "bg-bg font-medium text-ink" : "text-mut"}`}
            >
              {item === "numbers" ? "In numbers" : "In percent"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 rounded-[10px] bg-white p-[3px]">
          <button aria-label="Previous day" onClick={() => setPeriod((period + 3) % 4)} className="grid h-7 w-7 place-items-center rounded-[7px] hover:bg-bg"><ChevronLeft size={15} /></button>
          <span className="min-w-[84px] text-center text-[12px] font-medium">{periodLabel}</span>
          <button aria-label="Next day" onClick={() => setPeriod((period + 1) % 4)} className="grid h-7 w-7 place-items-center rounded-[7px] hover:bg-bg"><ChevronRight size={15} /></button>
        </div>
      </div>

      <section className="mb-2.5 grid grid-cols-6 gap-2 [&_.kpi-add]:hidden xl:grid-cols-[repeat(6,minmax(0,1fr))_56px] [&_.kpi-add]:xl:grid">
        {kpis.map(([label, value, change, tone]) => (
          <div key={label} className="min-w-0 rounded-[12px] bg-card px-[14px] py-[12px]">
            <div className="truncate text-[11px] text-mut">{label}</div>
            <div className="mt-0.5 text-[22px] font-medium leading-tight tracking-tight text-ink">
              {mode === "percent" && label !== "Open incidents" ? `${Math.round((Number(value) / 1240) * 1000) / 10}%` : Number(value).toLocaleString()}
              <small className={`ml-1.5 text-[11px] font-semibold ${tone === "good" ? "text-verified" : "text-failed"}`}>
                {tone === "good" ? "↗" : "↘"}{change}
              </small>
            </div>
          </div>
        ))}
        <button className="kpi-add grid min-h-[68px] place-items-center rounded-[12px] bg-card text-[20px] text-mut" aria-label="Add KPI"><Plus size={16} /></button>
      </section>

      <section className="mb-3.5 grid grid-cols-1 gap-2.5 xl:grid-cols-[1fr_1.35fr_1.1fr]">
        <div className="min-w-0 rounded-[12px] bg-card px-[14px] py-[12px]">
          <div className="mb-2 flex h-[24px] items-center gap-2">
            <h2 className="flex-1 text-[12px] font-medium">Submissions</h2>
            <div className="flex rounded-[9px] bg-bg p-[3px]">
              {["1h", "6h", "All"].map((item) => <button key={item} className={`rounded-[7px] px-2 py-0.5 text-[11px] ${item === "All" ? "bg-white text-ink" : "text-mut"}`}>{item}</button>)}
            </div>
          </div>
          <Donut reported={reported} values={values} />
        </div>

        <div className="min-w-0 rounded-[12px] bg-card px-[14px] py-[12px]">
          <div className="mb-2 flex h-[24px] items-center gap-2">
            <h2 className="flex-1 text-[12px] font-medium">Results received per hour</h2>
            <div className="flex rounded-[9px] bg-bg p-[3px]">
              {["Day −1", "Election day", "Day +1"].map((item, i) => <button key={item} onClick={() => setPeriod(i)} className={`rounded-[7px] px-2 py-0.5 text-[11px] ${i === period ? "bg-white text-ink" : "text-mut"}`}>{item}</button>)}
            </div>
          </div>
          <LineChart />
        </div>

        <div className="min-w-0 rounded-[12px] bg-card px-[14px] py-[12px]">
          <div className="mb-2 flex h-[24px] items-center gap-2">
            <h2 className="flex-1 text-[12px] font-medium">Verified per day</h2>
            <div className="flex rounded-[9px] bg-bg p-[3px]">
              {["7 days", "14 days"].map((item) => <button key={item} className={`rounded-[7px] px-2 py-0.5 text-[11px] ${item === "7 days" ? "bg-white text-ink" : "text-mut"}`}>{item}</button>)}
            </div>
          </div>
          <BarChart />
        </div>
      </section>

      <div className="mb-2 flex gap-[18px] overflow-x-auto px-0.5 text-mut">
        {(["All", "Recent", "Needs review", "Flagged", "Failed"] as Filter[]).map((item) => (
          <button key={item} onClick={() => setFilter(item)} className={`whitespace-nowrap border-b-2 px-0.5 pb-2 pt-1 ${filter === item ? "border-ink font-medium text-ink" : "border-transparent"}`}>{item}</button>
        ))}
      </div>

      <section className="overflow-hidden rounded-[12px] bg-card px-2 pb-3 pt-1">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse">
            <thead>
              <tr className="text-left text-[12px] text-mut">
                <th className="w-7 px-2 py-2.5 font-normal"></th>
                <th className="px-2 py-2.5 font-normal">Unit ID</th>
                <th className="px-2 py-2.5 font-normal">Votes cast ⇅</th>
                <th className="px-2 py-2.5 font-normal">Observer</th>
                <th className="px-2 py-2.5 font-normal">Verifier</th>
                <th className="px-2 py-2.5 font-normal">Time</th>
                <th className="px-2 py-2.5 font-normal">Issues</th>
                <th className="px-2 py-2.5 font-normal">Note</th>
                <th className="px-2 py-2.5 font-normal">LGA</th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? DEMO_ROWS.map((row) => (
                    <tr key={row.id} className="border-t border-line">
                      <td colSpan={9} className="px-2 py-2.5 text-mut">{row.id}</td>
                    </tr>
                  ))
                : visibleRows.map((row) => (
                    <tr key={row.id} className={`border-t border-line ${selected.has(row.id) ? "bg-selected" : ""}`}>
                      <td className="px-2 py-2.5">
                        <button
                          onClick={() => toggleRow(row.id)}
                          aria-label={`Select ${row.id}`}
                          className={`grid h-3.5 w-3.5 place-items-center rounded-[4px] border ${selected.has(row.id) ? "border-brand bg-brand after:h-[7px] after:w-1 after:rotate-45 after:border-b-[1.6px] after:border-r-[1.6px] after:border-white after:content-['']" : "border-check-border"}`}
                        />
                      </td>
                      <td className="px-2 py-2.5">{row.id}<span className="ml-1.5 inline-block h-2.5 w-2.5 rounded-[3px] border border-mut align-middle" /></td>
                      <td className="px-2 py-2.5">{row.votes.toLocaleString()}</td>
                      <td className="px-2 py-2.5"><span className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="grid h-5 w-5 place-items-center rounded-full bg-[#EEE] text-[8px] font-semibold not-italic text-[#666]">{initials(row.observer)}</i>{row.observer}</span></td>
                      <td className="px-2 py-2.5"><span className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="grid h-5 w-5 place-items-center rounded-full bg-[#EEE] text-[8px] font-semibold not-italic text-[#666]">{initials(row.verifier)}</i>{row.verifier}</span></td>
                      <td className="px-2 py-2.5">{row.time}</td>
                      <td className={`px-2 py-2.5 font-semibold ${row.issues === 0 ? "" : row.issues > 1 ? "text-failed" : "text-review"}`}>{row.issues}</td>
                      <td className="px-2 py-2.5">{row.note}</td>
                      <td className="px-2 py-2.5"><span className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="grid h-5 w-5 place-items-center rounded-full bg-[#EEE] text-[8px] font-semibold not-italic text-[#666]">{initials(row.lga)}</i>{row.lga}</span></td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        <div className="mt-1 flex gap-1 px-0.5">
          {[1, 2, 3, 4].map((page) => <button key={page} className={`grid h-6 min-w-6 place-items-center rounded-full ${page === 1 ? "bg-pill font-medium text-ink" : "text-mut"}`}>{page}</button>)}
        </div>
      </section>

      <p className="mt-2.5 text-[11px] text-mut">Simulated demonstration data. Not official election results. Unreported units are missing, never counted as zero.</p>
    </div>
  );
}
