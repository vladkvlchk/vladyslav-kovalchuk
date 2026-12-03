import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { posts, getPostBySlug } from "@/data/posts";
import { PostChart } from "@/components/charts/post-chart";
import { createAnchorFactory } from "@/lib/content/anchors";
import { stripInlineMarkdown } from "@/lib/content/markdown";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return {};
  return {
    title: post.title,
    description: post.summary,
  };
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

type Block = { kind: "html"; html: string } | { kind: "chart"; id: string };

// Minimal markdown for blog content: headings, code blocks, inline code, bold,
// links, paragraphs, lists. A line like `[[chart:some-id]]` embeds a chart.
function parseContent(content: string): Block[] {
  const blocks: Block[] = [];
  let html = "";
  let inCodeBlock = false;
  let inList = false;
  // Same ids as `splitPost` gives the sections, so /graph can link to them.
  const anchorFor = createAnchorFactory();

  const closeList = () => {
    if (inList) {
      html += "</ul>";
      inList = false;
    }
  };
  const flush = () => {
    closeList();
    if (html) blocks.push({ kind: "html", html });
    html = "";
  };

  for (const line of content.split("\n")) {
    if (line.startsWith("```")) {
      closeList();
      html += inCodeBlock ? "</code></pre>" : "<pre><code>";
      inCodeBlock = !inCodeBlock;
      continue;
    }

    if (inCodeBlock) {
      html +=
        line
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;") + "\n";
      continue;
    }

    const chart = line.match(/^\[\[chart:([a-z0-9-]+)\]\]$/);
    if (chart) {
      flush();
      blocks.push({ kind: "chart", id: chart[1] });
      continue;
    }

    if (line.startsWith("- ")) {
      if (!inList) {
        html += "<ul>";
        inList = true;
      }
      html += `<li>${inlineFormat(line.slice(2))}</li>`;
      continue;
    }

    closeList();
    if (line.startsWith("## ")) {
      const id = anchorFor(stripInlineMarkdown(line.slice(3)).trim());
      html += `<h2 id="${id}" class="anchor-target">${inlineFormat(line.slice(3))}</h2>`;
    } else if (line.trim() !== "") {
      html += `<p>${inlineFormat(line)}</p>`;
    }
  }

  flush();
  return blocks;
}

function inlineFormat(text: string): string {
  return text
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  return (
    <article className="py-16 sm:py-20">
      <Link
        href="/blog"
        className="text-sm text-zinc-400 dark:text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
      >
        &larr; All posts
      </Link>

      <header className="mt-6">
        <time
          dateTime={post.date}
          className="text-sm text-zinc-400 dark:text-zinc-500 tabular-nums"
        >
          {formatDate(post.date)}
        </time>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-3xl">
          {post.title}
        </h1>
      </header>

      <div className="prose mt-10 text-[15px] leading-relaxed text-zinc-500 dark:text-zinc-400">
        {parseContent(post.content).map((block, i) =>
          block.kind === "chart" ? (
            <PostChart key={i} id={block.id} />
          ) : (
            <div key={i} dangerouslySetInnerHTML={{ __html: block.html }} />
          )
        )}
      </div>
    </article>
  );
}
