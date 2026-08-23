import type { Metadata } from "next";
import { cases, sideProjects } from "@/data/cases";
import { CaseCard } from "@/components/case-card";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/section";
import { SideProjectList } from "@/components/side-project-list";

export const metadata: Metadata = {
  title: "Case Studies",
  description:
    "Selected frontend engineering work — design systems, performance optimization, and real-time collaboration.",
};

export default function CasesPage() {
  return (
    <>
      <PageHeader
        title="Case Studies"
        subtitle="Problems I have worked on, how I approached them, and what happened."
      />
      <div className="grid gap-12 py-12">
        {cases.map((c) => (
          <CaseCard key={c.slug} {...c} />
        ))}
      </div>

      <Section
        title="Also built"
        subtitle="Shipped, but without a write-up — the scope is on the label."
      >
        <SideProjectList projects={sideProjects} />
      </Section>
    </>
  );
}
