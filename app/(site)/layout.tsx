import { SiteShell } from "@/components/site-shell";

/** Every page except /graph, which fills the whole window. */
export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <SiteShell>{children}</SiteShell>;
}
