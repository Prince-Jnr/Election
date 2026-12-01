import { PublicShell } from "@/components/layout/public-shell";
export default function Methodology() {
  return (
    <PublicShell>
      <h1 className="text-3xl font-bold text-[#06142F]">Methodology</h1>
      <div className="prose prose-slate mt-4 max-w-3xl">
        <p>SEMS aggregates <strong>monitored</strong> results submitted by observers. Submitted figures are never silently modified. Every submission undergoes automated arithmetic validation and human verification before publication.</p>
        <h2>Arithmetic checks</h2>
        <ul>
          <li>Total ballots cast = valid votes + invalid votes</li>
          <li>Valid votes = sum of candidate votes</li>
          <li>Total ballots cast ≤ accredited voters</li>
          <li>Accredited voters ≤ registered voters</li>
        </ul>
        <h2>Coverage</h2>
        <p>Reporting coverage counts polling units with a published result. <strong>Polling units with no published result are not counted as zero votes.</strong> Totals therefore reflect only reported units and must be read alongside coverage percentage.</p>
        <h2>Monitored vs official</h2>
        <p>This platform reports monitored information. It is not an official electoral declaration. Publication of a result does not publish underlying evidence.</p>
        <h2>Corrections</h2>
        <p>Corrections create a new version; originals are preserved; publication history is retained.</p>
        <h2>Allegations vs findings</h2>
        <p>Incidents are reported as allegations unless marked verified. Unverified allegations are never presented as established facts.</p>
        
      </div>
    </PublicShell>
  );
}
