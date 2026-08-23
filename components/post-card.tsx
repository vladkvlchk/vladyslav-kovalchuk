import Link from "next/link";
import type { BlogPost } from "@/data/posts";

// Same tight halo as CaseCard — invisible on plain backgrounds, only does
// work on the home page where the ASCII art sits behind the text.
const glass =
  "inline-block w-fit rounded-md bg-background/60 px-2 py-0.5 backdrop-blur-[2px]";

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function PostCard({ slug, title, summary, date }: BlogPost) {
  return (
    <article className="group">
      <Link href={`/blog/${slug}`} className="block">
        {/* Wrapper keeps the date on its own line — `glass` makes both the
            time and the heading inline-block, so they would otherwise flow
            onto the same line. */}
        <div>
          <time
            dateTime={date}
            className={`text-xs text-zinc-400 dark:text-zinc-500 tabular-nums ${glass}`}
          >
            {formatDate(date)}
          </time>
        </div>
        <h3
          className={`mt-1 text-lg font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-zinc-600 dark:group-hover:text-zinc-300 transition-colors ${glass}`}
        >
          {title}
        </h3>
        <p
          className={`mt-1.5 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400 ${glass}`}
        >
          {summary}
        </p>
      </Link>
    </article>
  );
}
