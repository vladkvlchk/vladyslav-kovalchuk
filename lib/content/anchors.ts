/** "Fix 1: AbortController" → "fix-1-abortcontroller" */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Returns a function that turns headings into element ids, unique within one
 * page. Call it for the headings in document order: a page and the knowledge
 * graph both do, which is how a graph node links to the right heading.
 */
export function createAnchorFactory(): (heading: string) => string {
  const used = new Map<string, number>();
  return (heading) => {
    const base = slugify(heading) || "section";
    const count = (used.get(base) ?? 0) + 1;
    used.set(base, count);
    return count === 1 ? base : `${base}-${count}`;
  };
}
