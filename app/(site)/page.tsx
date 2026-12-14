import Image from "next/image";
import Link from "next/link";
import { cases } from "@/data/cases";
import { posts } from "@/data/posts";
import { CaseCard } from "@/components/case-card";
import { PostCard } from "@/components/post-card";
import { Section } from "@/components/section";
import { AsciiVideoBackground } from "@/components/ascii-video-background";
import { AuthorStructuredData } from "@/components/author-structured-data";

// Tight translucent backdrop used on text blocks so the ASCII art behind
// stays visible but doesn't compromise readability.
const glass =
  "inline-block w-fit rounded-md bg-background/60 px-2 py-0.5 backdrop-blur-[2px]";

const focus = [
  {
    title: "State that cannot lie",
    description:
      "Modelling UI state as discriminated unions instead of boolean flags, so impossible states are unrepresentable rather than merely unlikely.",
    proof: "8 states, 0 boolean flags in a trading UI",
    href: "/cases/trading-ui-irreversible-actions",
  },
  {
    title: "Measured performance",
    description:
      "Optimizing against numbers, not instinct — profiling first, then cutting the thing that actually costs, and reporting what it cost before and after.",
    proof: "1.8 MB video to 79 KB, ~3 ms per frame",
    href: "/cases/ascii-video-portfolio-background",
  },
  {
    title: "Interfaces that degrade",
    description:
      "Deciding which data is allowed to go stale, so the parts of a product that touch a user's money keep working when a backend does not.",
    proof: "Balances survive the API going down",
    href: "/cases/onchain-indexer-zero-eth-calls",
  },
];

export default function Home() {
  return (
    <>
      <AuthorStructuredData />
      <AsciiVideoBackground />
      {/* Hero */}
      <section className="pt-20 pb-16 sm:pt-28 sm:pb-20">
        <Image
          src="/me.png"
          alt="Vladyslav Kovalchuk"
          width={72}
          height={72}
          className="mb-6 rounded-full"
          priority
        />
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-4xl">
          <span className={glass}>Frontend engineer building</span>
          <br className="hidden sm:block" />{" "}
          <span className={glass}>interfaces that work.</span>
        </h1>
        <p
          className={`mt-4 max-w-xl text-lg leading-relaxed text-zinc-500 dark:text-zinc-400 ${glass}`}
        >
          I help product teams ship reliable, performant web applications.
          Focused on React, TypeScript, and the kind of frontend architecture
          that holds up under real-world complexity.
        </p>
        <div className="mt-8 flex gap-4">
          <Link
            href="/cases"
            className="inline-flex items-center rounded-full bg-zinc-900 dark:bg-zinc-100 px-5 py-2.5 text-sm font-medium text-white dark:text-zinc-900 transition-colors hover:bg-zinc-700 dark:hover:bg-zinc-300"
          >
            View Case Studies
          </Link>
          <Link
            href="/hire"
            className="inline-flex items-center rounded-full border border-zinc-200 dark:border-zinc-700 px-5 py-2.5 text-sm font-medium text-zinc-700 dark:text-zinc-300 transition-colors hover:border-zinc-300 dark:hover:border-zinc-600 hover:bg-zinc-50 dark:hover:bg-zinc-800"
          >
            Hire Me
          </Link>
        </div>
      </section>

      {/* Focus areas */}
      <Section title="What I focus on" glassTitle>
        <ul className="grid gap-6 sm:grid-cols-3">
          {focus.map((item) => (
            <li key={item.title}>
              <h3
                className={`text-sm font-semibold text-zinc-900 dark:text-zinc-100 ${glass}`}
              >
                {item.title}
              </h3>
              <p
                className={`mt-1.5 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400 ${glass}`}
              >
                {item.description}
              </p>
              <Link
                href={item.href}
                className={`mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors ${glass}`}
              >
                {item.proof} &rarr;
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {/* Selected cases */}
      <Section
        title="Selected engineering work"
        subtitle="The decision, the tradeoff, and what it still owes."
        glassTitle
      >
        <div className="grid gap-10">
          {cases.map((c) => (
            <CaseCard key={c.slug} {...c} />
          ))}
        </div>
        <div className="mt-10">
          <Link
            href="/cases"
            className={`text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors ${glass}`}
          >
            All case studies &rarr;
          </Link>
        </div>
      </Section>

      {/* Writing */}
      <Section
        title="Writing"
        subtitle="Notes on the React patterns I keep arguing about."
        glassTitle
      >
        <div className="grid gap-8">
          {posts.map((post) => (
            <PostCard key={post.slug} {...post} />
          ))}
        </div>
        <div className="mt-10">
          <Link
            href="/blog"
            className={`text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors ${glass}`}
          >
            All posts &rarr;
          </Link>
        </div>
      </Section>
    </>
  );
}
