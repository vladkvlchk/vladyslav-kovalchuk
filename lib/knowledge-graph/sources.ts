import { cases, sideProjects } from "@/data/cases";
import { posts } from "@/data/posts";
import { profiles, type ProfileService } from "@/data/profiles";
import { skills } from "@/data/skills";
import { pageTopics, topicAliases } from "@/data/topics";
import { createAnchorFactory, slugify } from "@/lib/content/anchors";
import { markdownToText, splitPost } from "@/lib/content/markdown";
import type { EdgeKind, NodeFamily, NodeImage, NodeKind } from "./types";

/**
 * Reads the site's content and describes it as nodes and structural links.
 * No embeddings and no layout here: this module only knows what exists and
 * what belongs to what.
 */

export interface SourceNode {
  id: string;
  kind: NodeKind;
  family: NodeFamily;
  title: string;
  excerpt: string;
  href: string | null;
  external: boolean;
  /** Id of the page an idea belongs to. */
  parentId: string | null;
  /** Plain text the node is embedded from, together with its title. */
  text: string;
  image?: NodeImage;
  service?: ProfileService;
}

export interface SourceLink {
  source: string;
  target: string;
  kind: Exclude<EdgeKind, "similar">;
}

export interface SourceGraph {
  nodes: SourceNode[];
  links: SourceLink[];
}

/**
 * A technology from a page's own `techStack` / `tags` becomes a node once a
 * second page names it too: one page naming it connects nothing. Topics
 * listed in `data/topics.ts` are always nodes.
 */
const MIN_PAGES_PER_STACK_TOPIC = 2;

const EXCERPT_LENGTH = 220;

/** Whole sentences up to `EXCERPT_LENGTH`, or a cut at a word boundary. */
function excerptOf(text: string): string {
  if (text.length <= EXCERPT_LENGTH) return text;
  let out = "";
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    if (out.length + sentence.length + 1 > EXCERPT_LENGTH) break;
    out += (out ? " " : "") + sentence;
  }
  if (out) return out;
  const cut = text.slice(0, EXCERPT_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

function canonicalTopic(raw: string): string {
  const name = raw.trim().replace(/\s+v?\d+(\.\d+)*$/i, "");
  return topicAliases[name.toLowerCase()] ?? name;
}

interface Page {
  node: SourceNode;
  /** Key of the page in `data/topics.ts`. */
  topicKey: string;
  stack: string[];
  parts: { kind: "decision" | "section"; anchor: string; title: string; text: string }[];
}

function decisionParts(decisions: { title: string; rationale: string }[]): Page["parts"] {
  const anchorFor = createAnchorFactory();
  return decisions.map((d) => ({
    kind: "decision" as const,
    anchor: anchorFor(d.title),
    title: d.title,
    text: d.rationale,
  }));
}

function collectPages(): Page[] {
  const pages: Page[] = [];

  for (const c of cases) {
    pages.push({
      node: {
        id: `case-${c.slug}`,
        kind: "case",
        family: "case",
        title: c.title,
        excerpt: excerptOf(c.summary),
        href: `/cases/${c.slug}`,
        external: false,
        parentId: null,
        text: [c.summary, c.problem, ...c.constraints, c.solution, c.outcome].join(" "),
        image:
          typeof c.image === "string" ? { src: c.image } : c.image && { src: c.image.light, dark: c.image.dark },
      },
      topicKey: `case/${c.slug}`,
      stack: c.techStack,
      parts: decisionParts(c.decisions),
    });
  }

  for (const p of posts) {
    const { intro, sections } = splitPost(p.content);
    pages.push({
      node: {
        id: `post-${p.slug}`,
        kind: "post",
        family: "post",
        title: p.title,
        excerpt: excerptOf(p.summary),
        href: `/blog/${p.slug}`,
        external: false,
        parentId: null,
        text: `${p.summary} ${markdownToText(intro)}`,
      },
      topicKey: `post/${p.slug}`,
      stack: [],
      parts: sections.map((s) => ({
        kind: "section" as const,
        anchor: s.anchor,
        title: s.title,
        text: markdownToText(s.markdown),
      })),
    });
  }

  for (const s of skills) {
    pages.push({
      node: {
        id: `skill-${s.slug}`,
        kind: "skill",
        family: "skill",
        title: s.title,
        excerpt: excerptOf(s.summary),
        href: `/skills/${s.slug}`,
        external: false,
        parentId: null,
        text: `${s.summary} ${s.description}`,
        image: { src: s.demo.poster },
      },
      topicKey: `skill/${s.slug}`,
      stack: s.tags,
      parts: decisionParts(s.decisions),
    });
  }

  for (const p of sideProjects) {
    const slug = slugify(p.name);
    pages.push({
      node: {
        id: `project-${slug}`,
        kind: "project",
        family: "skill",
        title: p.name,
        excerpt: p.tagline,
        href: p.live ?? p.href,
        external: true,
        parentId: null,
        text: [p.tagline, p.note ?? ""].join(" ").trim(),
      },
      topicKey: `project/${slug}`,
      stack: p.techStack,
      parts: [],
    });
  }

  for (const p of profiles) {
    pages.push({
      node: {
        id: `profile-${p.service}`,
        kind: "profile",
        family: "profile",
        title: p.name,
        excerpt: p.handle,
        href: p.href,
        external: true,
        parentId: null,
        text: p.about,
        service: p.service,
      },
      topicKey: `profile/${p.service}`,
      stack: [],
      parts: [],
    });
  }

  return pages;
}

export function collectSources(): SourceGraph {
  const pages = collectPages();
  const nodes: SourceNode[] = [];
  const links: SourceLink[] = [];

  const unknownKeys = Object.keys(pageTopics).filter(
    (key) => !pages.some((page) => page.topicKey === key)
  );
  if (unknownKeys.length > 0) {
    throw new Error(`data/topics.ts names pages that do not exist: ${unknownKeys.join(", ")}`);
  }

  // topic key (lower case) → label, and the pages that name it
  const topics = new Map<string, { label: string; curated: boolean; pageIds: Set<string> }>();
  const addTopic = (raw: string, pageId: string, curated: boolean) => {
    const label = canonicalTopic(raw);
    const key = label.toLowerCase();
    const topic = topics.get(key) ?? { label, curated: false, pageIds: new Set<string>() };
    topic.curated ||= curated;
    topic.pageIds.add(pageId);
    topics.set(key, topic);
  };

  for (const page of pages) {
    nodes.push(page.node);
    for (const part of page.parts) {
      const id = `${page.node.id}--${part.anchor}`;
      nodes.push({
        id,
        kind: part.kind,
        family: page.node.family,
        title: part.title,
        excerpt: excerptOf(part.text),
        href: `${page.node.href}#${part.anchor}`,
        external: false,
        parentId: page.node.id,
        text: part.text,
      });
      links.push({ source: page.node.id, target: id, kind: "part" });
    }
    for (const raw of page.stack) addTopic(raw, page.node.id, false);
    for (const raw of pageTopics[page.topicKey] ?? []) addTopic(raw, page.node.id, true);
  }

  // No page of this site is about a profile, so nothing would hold a profile
  // in place. They hold on to each other: one small group, apart from the rest.
  const profileIds = pages.flatMap((page) => (page.node.kind === "profile" ? [page.node.id] : []));
  profileIds.forEach((source, i) => {
    for (const target of profileIds.slice(i + 1)) links.push({ source, target, kind: "profile" });
  });

  for (const [key, topic] of topics) {
    if (!topic.curated && topic.pageIds.size < MIN_PAGES_PER_STACK_TOPIC) continue;
    const id = `topic-${slugify(key)}`;
    nodes.push({
      id,
      kind: "topic",
      family: "topic",
      title: topic.label,
      excerpt: "",
      href: null,
      external: false,
      parentId: null,
      text: "",
    });
    for (const pageId of topic.pageIds) links.push({ source: pageId, target: id, kind: "topic" });
  }

  const ids = new Set<string>();
  for (const node of nodes) {
    if (ids.has(node.id)) throw new Error(`Two graph nodes share the id "${node.id}".`);
    ids.add(node.id);
  }

  return { nodes, links };
}
