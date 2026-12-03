import { createAnchorFactory } from "./anchors";

/**
 * Helpers for the small markdown dialect blog posts are written in:
 * `## ` headings, fenced code, lists, `**bold**`, `` `code` ``, links and
 * `[[chart:id]]` embeds.
 */

const FENCE = "```";
const HEADING = "## ";
const CHART = /^\[\[chart:[a-z0-9-]+\]\]$/;

/** Removes inline markup and keeps the words: "`useMemo` is **not** free" → "useMemo is not free". */
export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "$1");
}

/** Prose of a markdown fragment as one line of plain text. Code blocks and charts are left out. */
export function markdownToText(markdown: string): string {
  const lines: string[] = [];
  let inCode = false;
  for (const line of markdown.split("\n")) {
    if (line.startsWith(FENCE)) {
      inCode = !inCode;
      continue;
    }
    if (inCode || CHART.test(line) || line.trim() === "") continue;
    const text = line.startsWith(HEADING)
      ? line.slice(HEADING.length)
      : line.startsWith("- ")
        ? line.slice(2)
        : line;
    lines.push(stripInlineMarkdown(text).trim());
  }
  return lines.join(" ");
}

export interface PostSection {
  title: string;
  /** Id of the section's heading on the post page. */
  anchor: string;
  markdown: string;
}

/** Splits a post into the text before its first heading and its `## ` sections. */
export function splitPost(content: string): { intro: string; sections: PostSection[] } {
  const anchorFor = createAnchorFactory();
  const intro: string[] = [];
  const sections: { title: string; anchor: string; lines: string[] }[] = [];
  let inCode = false;

  for (const line of content.split("\n")) {
    if (line.startsWith(FENCE)) inCode = !inCode;
    if (!inCode && line.startsWith(HEADING)) {
      const title = stripInlineMarkdown(line.slice(HEADING.length)).trim();
      sections.push({ title, anchor: anchorFor(title), lines: [] });
      continue;
    }
    (sections.at(-1)?.lines ?? intro).push(line);
  }

  return {
    intro: intro.join("\n"),
    sections: sections.map(({ title, anchor, lines }) => ({
      title,
      anchor,
      markdown: lines.join("\n"),
    })),
  };
}
