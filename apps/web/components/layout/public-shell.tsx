import { PublicHeader, PublicFooter } from "./public-header";

export function PublicShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#F4F7FC] dark:bg-[#0d1510]">
      <PublicHeader />
      <main className={`mx-auto w-full flex-1 px-4 sm:px-6 py-8 md:py-12 ${wide ? "max-w-screen-2xl" : "max-w-7xl"}`}>
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
