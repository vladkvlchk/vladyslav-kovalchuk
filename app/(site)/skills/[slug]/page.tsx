import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { skills, getSkillBySlug } from "@/data/skills";
import { createAnchorFactory } from "@/lib/content/anchors";
import { DemoVideo } from "@/components/demo-video";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return skills.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const skill = getSkillBySlug(slug);
  if (!skill) return {};
  return {
    title: skill.title,
    description: skill.summary,
  };
}

export default async function SkillPage({ params }: PageProps) {
  const { slug } = await params;
  const skill = getSkillBySlug(slug);
  if (!skill) notFound();
  // Same ids as the knowledge graph gives the decisions, so /graph can link to them.
  const anchorFor = createAnchorFactory();

  return (
    <article className="py-16 sm:py-20">
      <Link
        href="/skills"
        className="text-sm text-zinc-400 dark:text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
      >
        &larr; All skills
      </Link>

      <h1 className="mt-6 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-3xl">
        {skill.title}
      </h1>

      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Tags">
        {skill.tags.map((tag) => (
          <li
            key={tag}
            className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-400"
          >
            {tag}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex gap-4">
        <a
          href={skill.repo}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-zinc-900 dark:text-zinc-100 underline underline-offset-2 decoration-zinc-300 dark:decoration-zinc-600 hover:decoration-zinc-900 dark:hover:decoration-zinc-100 transition-colors"
        >
          Source on GitHub {"↗"}
        </a>
      </div>

      <figure className="mt-8">
        <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
          <DemoVideo
            src={skill.demo.video}
            poster={skill.demo.poster}
            label={`Demo video of ${skill.slug}`}
          />
        </div>
        <figcaption className="mt-3 text-sm leading-relaxed text-zinc-400 dark:text-zinc-500">
          {skill.demo.caption}
        </figcaption>
      </figure>

      <div className="mt-12 space-y-12">
        <SkillSection title="What it does">
          <p>{skill.description}</p>
        </SkillSection>

        <SkillSection title="Install">
          <pre className="overflow-x-auto rounded-lg bg-zinc-900 px-5 py-4 font-mono text-sm leading-relaxed text-zinc-200 dark:bg-zinc-800">
            <code>{skill.install.join("\n")}</code>
          </pre>
          <p className="mt-3">
            Or copy the skill folder into{" "}
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[0.875em] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              ~/.claude/skills/
            </code>
            . Needs {skill.requirements}
          </p>
        </SkillSection>

        <SkillSection title="Use">
          <p>Ask in your own words, for example:</p>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            {skill.prompts.map((prompt) => (
              <li key={prompt}>{prompt}</li>
            ))}
          </ul>
        </SkillSection>

        <SkillSection title="What you get">
          <dl className="space-y-2">
            {skill.outputs.map((o) => (
              <div key={o.name} className="flex flex-wrap gap-x-2">
                <dt className="font-mono text-[0.9em] text-zinc-900 dark:text-zinc-100">{o.name}</dt>
                <dd>— {o.detail}</dd>
              </div>
            ))}
          </dl>
        </SkillSection>

        <SkillSection title="Key technical decisions">
          <dl className="space-y-6">
            {skill.decisions.map((d) => (
              <div key={d.title} id={anchorFor(d.title)} className="anchor-target">
                <dt className="font-medium text-zinc-900 dark:text-zinc-100">{d.title}</dt>
                <dd className="mt-1 text-zinc-500 dark:text-zinc-400">{d.rationale}</dd>
              </div>
            ))}
          </dl>
        </SkillSection>
      </div>
    </article>
  );
}

function SkillSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">{title}</h2>
      <div className="mt-3 text-[15px] leading-relaxed text-zinc-500 dark:text-zinc-400">
        {children}
      </div>
    </section>
  );
}
