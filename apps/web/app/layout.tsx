import type { Metadata } from "next";
import { ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

export const metadata: Metadata = {
  title: "SEMS",
  description:
    "SEMS — National Electoral Monitoring, Intelligence and Live Results Platform.",
  keywords: ["SEMS", "electoral monitoring", "Nigeria", "live results", "transparency"],
  icons: {
    icon: "/brand/sems-icon-navy.svg",
    shortcut: "/brand/sems-icon-navy.svg",
    apple: "/brand/sems-icon-navy.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-[#F4F7FC] text-[#06142F]" suppressHydrationWarning>
        {children}
        <ThemeToggle />
      </body>
    </html>
  );
}
