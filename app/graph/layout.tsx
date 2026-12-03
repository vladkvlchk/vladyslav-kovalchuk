import { Header } from "@/components/header";

/** The graph fills the window below the header: no reading column and no footer. */
export default function GraphLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <main className="relative min-h-0 flex-1">{children}</main>
    </div>
  );
}
