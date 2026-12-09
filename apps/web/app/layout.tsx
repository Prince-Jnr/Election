import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SEMS | Electoral Monitoring Administration",
  description: "SEMS electoral monitoring administration platform.",
  keywords: ["SEMS", "electoral monitoring", "Nigeria", "live results", "transparency"],
  robots: { index: false, follow: false },
  icons: {
    icon: "/brand/sems-icon-navy.svg",
    shortcut: "/brand/sems-icon-navy.svg",
    apple: "/brand/sems-icon-navy.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-bg text-ink">
        {children}
      </body>
    </html>
  );
}
