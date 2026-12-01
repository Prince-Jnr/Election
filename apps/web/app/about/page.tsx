import Image from "next/image";
import { PublicShell } from "@/components/layout/public-shell";

export default function About() {
  return (
    <PublicShell>
      <div className="max-w-3xl space-y-6">
        <Image
          src="/brand/sems-stacked-light.svg"
          alt="SEMS"
          width={220}
          height={240}
          className="h-36 w-auto"
        />
        <h1 className="text-3xl font-bold text-[#06142F]">About SEMS</h1>
        <div className="prose prose-slate max-w-none">
          <p>
            <strong>SEMS</strong> is a unified electoral monitoring, intelligence and transparency platform,
            designed for institutional and government-facing use. One shared backend, one authoritative database, three clients: responsive web, native Android, native iOS.
          </p>
          <p>
            The platform supports the full monitoring cycle: field observation, result capture, arithmetic verification, human review,
            publication and public transparency — connecting observers from polling unit to nation.
          </p>
        </div>
      </div>
    </PublicShell>
  );
}
