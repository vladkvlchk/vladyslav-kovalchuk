import { AnchorHighlight } from "@/components/anchor-highlight";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";

/** The frame of every reading page: header, a centred text column, footer. */
export function SiteShell({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <Header />
      <main className="relative z-10 mx-auto max-w-3xl px-6">{children}</main>
      <Footer />
      <AnchorHighlight />
    </>
  );
}
