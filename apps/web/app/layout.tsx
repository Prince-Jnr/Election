import type { Metadata } from "next";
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
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("sems-theme");if(t==="dark"){document.documentElement.dataset.theme="dark";document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark"}}catch(e){}})()`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#F4F7FC] text-[#06142F] dark:bg-[#0d1510] dark:text-[#e6eee6]" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
