"use client";

import { useState } from "react";
import { jsPDF } from "jspdf";
import { adminFetch } from "@/lib/admin-api";

export default function ReportsAdmin() {
  const [busy, setBusy] = useState<string | null>(null);

  async function downloadPdf(endpoint: string, title: string, filename: string) {
    setBusy(filename);
    try {
      const data = await adminFetch<unknown>(endpoint);
      if (data === null) {
        alert(`Could not load ${title.toLowerCase()} data. Check your access and try again.`);
        return;
      }

      const pdf = new jsPDF();
      const margin = 14;
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(16);
      pdf.text(title, margin, 18);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.text(`Generated ${new Date().toLocaleString()}`, margin, 25);
      pdf.setFont("courier", "normal");
      pdf.setFontSize(8);

      const content = JSON.stringify(data, null, 2) ?? String(data);
      const lines = pdf.splitTextToSize(content, pageWidth - margin * 2);
      let y = 33;
      for (const line of lines) {
        if (y > pageHeight - margin) {
          pdf.addPage();
          y = margin;
        }
        pdf.text(line, margin, y);
        y += 4;
      }
      const pdfUrl = URL.createObjectURL(pdf.output("blob"));
      const link = document.createElement("a");
      link.href = pdfUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 60_000);
    } catch (err) {
      alert(err instanceof Error ? `Could not generate ${title.toLowerCase()} PDF: ${err.message}` : `Could not generate ${title.toLowerCase()} PDF.`);
    } finally {
      setBusy(null);
    }
  }

  const REPORTS = [
    { title: "Results export",   desc: "All submitted results with arithmetic status and timestamps.", endpoint: "/results",           file: "ewn-results.pdf" },
    { title: "Incidents export", desc: "All reported incidents, severity and verification status.",     endpoint: "/incidents",         file: "ewn-incidents.pdf" },
    { title: "Observers export", desc: "Accredited observers, codes, status and training completion.",  endpoint: "/observers",         file: "ewn-observers.pdf" },
    { title: "Audit trail",      desc: "Immutable log of sensitive platform actions and decisions.",    endpoint: "/admin/audit",       file: "ewn-audit.pdf" },
    { title: "Analytics summary",desc: "State coverage, reporting counts and candidate performance.",   endpoint: "/analytics/dashboard", file: "ewn-analytics.pdf" },
  ];

  return (
    <div className="space-y-6 page-fade">
      <div>
        <h1 className="text-2xl font-bold text-white">Reports</h1>
        <p className="mt-1 text-sm text-[#4B6490]">Generate and download structured exports from live database records. Access-controlled by role.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {REPORTS.map((r) => (
          <div key={r.file} className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5 flex items-start justify-between gap-4">
            <div>
              <div className="font-semibold text-white">{r.title}</div>
              <p className="mt-1 text-xs text-[#4B6490] leading-relaxed">{r.desc}</p>
            </div>
            <button
              onClick={() => downloadPdf(r.endpoint, r.title, r.file)}
              disabled={busy === r.file}
              className="shrink-0 rounded-lg bg-[#155EEF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50"
            >
              {busy === r.file ? "Generating PDF…" : "Download PDF"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
