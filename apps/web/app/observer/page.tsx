"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { adminFetch } from "@/lib/admin-api";

interface Assignment { id: string; pollingUnitId: string; status: string; electionId: string }

export default function ObserverHome() {
  const router = useRouter();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [user, setUser] = useState<{ fullName?: string; email?: string; roles?: string[] } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      adminFetch<Assignment[]>("/observers/me/assignments"),
      adminFetch<{ fullName?: string; email?: string; roles?: string[] }>("/auth/me"),
    ]).then(([assignments, currentUser]) => {
      if (!active) return;
      if (!currentUser) {
        router.replace("/auth");
        return;
      }
      setUser(currentUser);
      setAssignments(assignments ?? []);
      setReady(true);
    });
    return () => { active = false; };
  }, [router]);

  if (!ready) return null;

  return (
    <div className="min-h-dvh bg-[#F4F7FC]">
      <header className="border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <Image src="/brand/sems-horizontal-light.svg" alt="SEMS" width={120} height={52} className="h-9 w-auto" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 border-l border-slate-200 pl-2.5">Observer Portal</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 hidden sm:inline">{user?.fullName}</span>
            <button
              onClick={async () => {
                try {
                  await fetch("/api/v1/auth/logout", { method: "POST" });
                } finally {
                  localStorage.clear();
                  router.replace("/auth");
                }
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl p-4 sm:p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#06142F]">Welcome, {user?.fullName ?? "Observer"}</h1>
          <p className="mt-1 text-sm text-slate-500">Your polling-unit assignments and field monitoring status.</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
          <div className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-[#06142F]">
            Assigned Polling Units ({assignments.length})
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3">Polling Unit</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assignments.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-5 py-10 text-center text-sm text-slate-400">
                    No polling units assigned yet. An administrator will assign you once your deployment is scheduled.
                  </td>
                </tr>
              ) : assignments.map((a) => (
                <tr key={a.id}>
                  <td className="px-5 py-3 font-mono text-xs text-[#06142F]">{a.pollingUnitId}</td>
                  <td className="px-5 py-3">
                    <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">{a.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
