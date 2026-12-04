import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { dot, loadStaticModel, normalizeInPlace } from "@/lib/embedding/static-model";
import { layoutGraph, type LayoutLink } from "./layout";
import { encodeSearchIndex } from "./search-index";
import { collectSources, type SourceNode } from "./sources";
import type { EdgeKind, GraphEdge, GraphNode, KnowledgeGraph } from "./types";

/**
 * Builds the knowledge graph from the site's content: embeds every node,
 * links the ones that are close in meaning, lays the graph out in 3D and
 * writes the search index. Runs on the server only — at build time for the
 * static /graph page, and on demand in development.
 */

/** Packed by `scripts/pack-embedding-model.mjs`; served from /public as well. */
const MODEL_FILE = "embeddings/potion-base-4m.s2v";
const SEARCH_INDEX_PATH = "/graph/search-index";

/** A title says what a node is about in few words, so it counts for more than its length. */
const TITLE_WEIGHT = 0.25;

/** Two nodes are linked as similar when each is among the other's nearest … */
const SIMILAR_NEIGHBOURS = 3;
/** … and their centred cosine similarity is at least this. */
const SIMILAR_MIN = 0.25;

const RELATED_COUNT = 4;
const RELATED_MIN = 0.2;

/** Sentences shorter than this are headings and fragments; they match anything. */
const MIN_SENTENCE_WORDS = 4;

const LABEL_LENGTH = 34;

/** Rest length and pull of each kind of edge in the layout. */
const SPRINGS: Record<EdgeKind, { distance: number; strength: number }> = {
  part: { distance: 0.55, strength: 1 },
  topic: { distance: 1.1, strength: 0.45 },
  similar: { distance: 1.0, strength: 0.2 },
  profile: { distance: 0.5, strength: 1 },
};

/** "Hosted card fields: an SDK that …" → "Hosted card fields" */
function shortLabel(title: string): string {
  const clause = title.split(/: | — |\. /)[0];
  const text = clause.length >= 12 ? clause : title;
  if (text.length <= LABEL_LENGTH) return text.replace(/[.:]$/, "");
  const cut = text.slice(0, LABEL_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => sentence.split(/\s+/).length >= MIN_SENTENCE_WORDS);
}

/**
 * Whether a node takes part in similarity links. Topics, bare project links
 * and profiles carry too little text.
 */
function hasProse(node: SourceNode): boolean {
  return node.kind !== "topic" && node.kind !== "project" && node.kind !== "profile";
}

interface Built {
  graph: KnowledgeGraph;
  searchIndex: Uint8Array<ArrayBuffer>;
}

function build(): Built {
  const { nodes: sources, links } = collectSources();
  const indexOf = new Map(sources.map((node, i) => [node.id, i]));
  const pageOf = (i: number) => sources[i].parentId ?? sources[i].id;

  const modelBytes = fs.readFileSync(path.join(process.cwd(), "public", MODEL_FILE));
  const model = loadStaticModel(
    modelBytes.buffer.slice(modelBytes.byteOffset, modelBytes.byteOffset + modelBytes.byteLength)
  );

  // --- embeddings ----------------------------------------------------------
  const titleVectors = sources.map((node) => model.embed(node.title));
  const nodeVectors = sources.map((node, i) => {
    if (!node.text) return titleVectors[i];
    const body = model.embed(node.text);
    const mixed = new Float32Array(model.dim);
    for (let j = 0; j < mixed.length; j++) {
      mixed[j] = TITLE_WEIGHT * titleVectors[i][j] + (1 - TITLE_WEIGHT) * body[j];
    }
    return normalizeInPlace(mixed);
  });
  const searchRows = sources.map((node, i) =>
    node.text
      ? [nodeVectors[i], titleVectors[i], ...sentencesOf(node.text).map((s) => model.embed(s))]
      : [nodeVectors[i]]
  );

  // Every text on this site shares a direction (it is all engineering prose),
  // which makes raw cosines high across the board. Subtracting the mean leaves
  // what sets a node apart, and that is what "similar" should compare.
  const prose = sources.flatMap((node, i) => (hasProse(node) ? [i] : []));
  const mean = new Float32Array(model.dim);
  for (const i of prose) {
    for (let j = 0; j < mean.length; j++) mean[j] += nodeVectors[i][j] / prose.length;
  }
  const centred = sources.map((node, i) =>
    hasProse(node) ? normalizeInPlace(nodeVectors[i].map((x, j) => x - mean[j])) : null
  );

  // --- similarity ----------------------------------------------------------
  /** For each prose node, the prose nodes of other pages, nearest first. */
  const nearest = new Map<number, { node: number; similarity: number }[]>();
  for (const i of prose) {
    nearest.set(
      i,
      prose
        .filter((j) => pageOf(j) !== pageOf(i))
        .map((j) => ({ node: j, similarity: dot(centred[i]!, centred[j]!) }))
        .sort((a, b) => b.similarity - a.similarity || a.node - b.node)
    );
  }
  const closeNeighbours = (i: number) =>
    (nearest.get(i) ?? [])
      .slice(0, SIMILAR_NEIGHBOURS)
      .filter((n) => n.similarity >= SIMILAR_MIN)
      .map((n) => n.node);

  const edges: GraphEdge[] = links.map((link) => ({
    source: indexOf.get(link.source)!,
    target: indexOf.get(link.target)!,
    kind: link.kind,
  }));
  for (const i of prose) {
    for (const j of closeNeighbours(i)) {
      if (i < j && closeNeighbours(j).includes(i)) {
        edges.push({ source: i, target: j, kind: "similar" });
      }
    }
  }

  // --- layout --------------------------------------------------------------
  const positions = layoutGraph({
    count: sources.length,
    links: edges.map((edge): LayoutLink => ({ ...edge, ...SPRINGS[edge.kind] })),
    vectors: centred,
  });

  const degree = new Array<number>(sources.length).fill(0);
  for (const edge of edges) {
    degree[edge.source]++;
    degree[edge.target]++;
  }

  const round = (value: number) => Math.round(value * 10000) / 10000;
  const nodes: GraphNode[] = sources.map((node, i) => ({
    id: node.id,
    kind: node.kind,
    family: node.family,
    title: node.title,
    label: shortLabel(node.title),
    excerpt: node.excerpt,
    href: node.href,
    external: node.external,
    parent: node.parentId ? indexOf.get(node.parentId)! : -1,
    x: round(positions[i][0]),
    y: round(positions[i][1]),
    z: round(positions[i][2]),
    degree: degree[i],
    related: (nearest.get(i) ?? [])
      .filter((n) => n.similarity >= RELATED_MIN)
      .slice(0, RELATED_COUNT)
      .map((n) => n.node),
    ...(node.image && { image: node.image }),
    ...(node.service && { service: node.service }),
  }));

  // --- search assets -------------------------------------------------------
  // The index is only valid for the node list it was built with, and its
  // vectors only for the model that made them, so its version covers all
  // three. The model has a version of its own: it stays in the browser cache
  // when the content changes.
  const modelVersion = createHash("sha256").update(modelBytes).digest("hex").slice(0, 12);
  const hash = createHash("sha256");
  hash.update(modelVersion);
  hash.update(JSON.stringify(nodes.map((node) => node.id)));
  for (const rows of searchRows) for (const row of rows) hash.update(new Uint8Array(row.buffer));
  const version = hash.digest("hex").slice(0, 12);
  const searchIndex = encodeSearchIndex(version, model.dim, searchRows);

  return {
    graph: {
      nodes,
      edges,
      search: {
        version,
        model: { url: `/${MODEL_FILE}?v=${modelVersion}`, bytes: modelBytes.byteLength },
        index: { url: `${SEARCH_INDEX_PATH}?v=${version}`, bytes: searchIndex.byteLength },
      },
    },
    searchIndex,
  };
}

let built: Built | undefined;

export function getKnowledgeGraph(): KnowledgeGraph {
  return (built ??= build()).graph;
}

export function getSearchIndex(): Uint8Array<ArrayBuffer> {
  return (built ??= build()).searchIndex;
}
