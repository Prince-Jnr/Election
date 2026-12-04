import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { apiFetch } from "@/lib/api";

interface Election {
  id: string;
  slug: string;
  name: string;
  status: string;
  type: string;
  electionDate: string | null;
  description: string | null;
}

const STATUS_COLOR: Record<string, string> = {
  ACTIVE:    "bg-green-100 text-green-800 border-green-200",
  SCHEDULED: "bg-blue-100 text-blue-800 border-blue-200",
  COMPLETED: "bg-slate-100 text-slate-700 border-slate-200",
  PAUSED:    "bg-yellow-100 text-yellow-800 border-yellow-200",
  DRAFT:     "bg-slate-100 text-slate-500 border-slate-100",
  ARCHIVED:  "bg-slate-50 text-slate-400 border-slate-100",
};

export default async function ElectionsPage() {
  const elections = (await apiFetch<Election[]>("/public/elections")) ?? [];

  const active    = elections.filter((e) => e.status === "ACTIVE");
  const upcoming  = elections.filter((e) => e.status === "SCHEDULED");
  const completed = elections.filter((e) => e.status === "COMPLETED");
  const other     = elections.filter((e) => !["ACTIVE","SCHEDULED","COMPLETED"].includes(e.status));

  const sections = [
    { label: "Active elections", items: active, emptyMsg: "No elections currently active." },
    { label: "Upcoming elections", items: upcoming, emptyMsg: "No scheduled elections." },
    { label: "Completed elections", items: completed, emptyMsg: null },
    { label: "Other", items: other, emptyMsg: null },
  ].filter((s) => s.items.length > 0 || s.emptyMsg);

  return (
    <PublicShell>
      <div className="space-y-10">
        <div>
          <h1 className="text-3xl font-bold text-[#06142F] dark:text-[#e6eee6]">Election directory</h1>
          <p className="mt-2 text-slate-500 dark:text-[#a0b0a2]">
            All published elections monitored by SEMS.
          </p>
        </div>

        {elections.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-[0_10px_30px_rgba(15,23,42,0.10)] dark:border-[#2b3b2e] dark:bg-[#141f17] dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)]">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F4F7FC]">
              <svg className="h-7 w-7 text-[#155EEF]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-[#06142F]">No elections published</h2>
            <p className="mt-2 text-sm text-slate-500">Elections will appear here once they are published by the platform administrator.</p>
          </div>
        ) : (
          sections.map((section) => (
            <div key={section.label}>
              <h2 className="mb-4 text-lg font-semibold text-[#06142F]">{section.label}</h2>
              {section.items.length === 0 && section.emptyMsg ? (
                <p className="text-sm text-slate-400">{section.emptyMsg}</p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {section.items.map((e) => (
                    <div key={e.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.10)] hover:shadow-[0_16px_36px_rgba(15,23,42,0.16)] transition-shadow dark:border-[#2b3b2e] dark:bg-[#141f17] dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)] dark:hover:shadow-[0_16px_38px_rgba(0,0,0,0.52)]">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_COLOR[e.status] ?? "bg-slate-100 text-slate-500"}`}>
                            {e.status}
                          </span>
                          <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                            {e.type.replace(/_/g, " ")}
                          </span>
                        </div>
                      </div>
                      <h3 className="mt-3 text-lg font-bold text-[#06142F] leading-snug">{e.name}</h3>
                      {e.electionDate && (
                        <p className="mt-1 text-sm text-slate-500">
                          {new Date(e.electionDate).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })}
                        </p>
                      )}
                      {e.description && (
                        <p className="mt-2 text-sm text-slate-400 line-clamp-2 leading-relaxed">{e.description}</p>
                      )}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Link href={`/elections/${e.slug}`}
                          className="rounded-lg bg-[#F4F7FC] px-3.5 py-2 text-sm font-medium text-[#06142F] hover:bg-[#E8EEF8] transition-colors">
                          Overview
                        </Link>
                        <Link href={`/elections/${e.slug}/results`}
                          className="rounded-lg bg-[#155EEF] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] transition-colors">
                          Live results
                        </Link>
                        <Link href={`/elections/${e.slug}/map`}
                          className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors">
                          Map
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </PublicShell>
  );
}
