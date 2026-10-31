import type { Metadata } from "next";
import { skills } from "@/data/skills";
import { SkillCard } from "@/components/skill-card";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = {
  title: "Claude Code Skills",
  description:
    "Claude Code skills I build and use — installable, with the source on GitHub.",
};

export default function SkillsPage() {
  return (
    <>
      <PageHeader
        title="Claude Code Skills"
        subtitle="Workflows I taught Claude to do well — installable, with the source on GitHub."
      />
      <div className="grid gap-12 py-12">
        {skills.map((s) => (
          <SkillCard key={s.slug} {...s} />
        ))}
      </div>
    </>
  );
}
