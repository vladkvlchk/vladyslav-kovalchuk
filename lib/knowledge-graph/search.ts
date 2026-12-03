import type { StaticEmbeddingModel } from "@/lib/embedding/static-model";
import { rowSimilarity, type SearchIndex } from "./search-index";
import type { GraphNode } from "./types";

/**
 * Ranks the nodes of the graph for a query.
 *
 * With the embedding model loaded the ranking is by meaning: the query becomes
 * a vector and every node is scored by how close it is. Until the model
 * arrives, and if it never does, the ranking falls back to matching words.
 */

export interface SearchHit {
  /** Index of the node in `graph.nodes`. */
  node: number;
  score: number;
}

export interface SemanticSearch {
  model: StaticEmbeddingModel;
  index: SearchIndex;
}

export const MAX_HITS = 8;

/**
 * How much of the score comes from the node as a whole; the rest comes from
 * its best-matching sentence. A long node averages many sentences, so a query
 * about one of them would otherwise get lost.
 */
const WHOLE_NODE_WEIGHT = 0.5;
/** Added for a query whose words appear in the node's title or excerpt. */
const WORD_MATCH_BONUS = 0.15;
/**
 * Below this a node is not about the query. Queries about nothing on the site
 * ("banana smoothie recipe") score 0.19–0.43 at best and real ones 0.26–1.0,
 * so no value separates them cleanly; this one drops most of the noise and
 * few real answers.
 */
const MIN_SEMANTIC_SCORE = 0.33;
/** A hit scoring less than this share of the best one is noise next to it. */
const MIN_SHARE_OF_BEST = 0.72;

const STOP_WORDS = new Set(
  "a an and are as at be but by do does for from how i if in into is it its my no not of on or so than that the their then there this to was what when where which who why with you your".split(
    " "
  )
);

function queryTerms(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 1 && !STOP_WORDS.has(term));
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface Searcher {
  search(query: string, semantic: SemanticSearch | null): SearchHit[];
}

export function createSearcher(nodes: readonly GraphNode[]): Searcher {
  const titles = nodes.map((node) => node.title.toLowerCase());
  const excerpts = nodes.map((node) => node.excerpt.toLowerCase());

  /** 0–1: the share of query words the node contains. A title match counts in full. */
  const wordScores = (query: string): Float32Array => {
    const scores = new Float32Array(nodes.length);
    const terms = queryTerms(query);
    if (terms.length === 0) return scores;
    for (const term of terms) {
      // A query word matches the start of a word: "cach" finds "caching".
      const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(term)}`, "u");
      for (let i = 0; i < nodes.length; i++) {
        if (pattern.test(titles[i])) scores[i] += 1;
        else if (pattern.test(excerpts[i])) scores[i] += 0.6;
      }
    }
    for (let i = 0; i < scores.length; i++) scores[i] /= terms.length;
    return scores;
  };

  const byScore = (a: SearchHit, b: SearchHit) => b.score - a.score || a.node - b.node;

  return {
    search(query, semantic) {
      if (query.trim() === "") return [];
      const words = wordScores(query);

      const vector = semantic?.model.embed(query);
      const hasVector = vector?.some((x) => x !== 0) ?? false;
      if (!semantic || !vector || !hasVector) {
        const hits: SearchHit[] = [];
        for (let i = 0; i < nodes.length; i++) {
          if (words[i] > 0) hits.push({ node: i, score: words[i] });
        }
        return hits.sort(byScore).slice(0, MAX_HITS);
      }

      const { index } = semantic;
      const hits: SearchHit[] = [];
      for (let i = 0; i < nodes.length; i++) {
        const first = index.offsets[i];
        const whole = rowSimilarity(index, first, vector);
        let best = whole;
        for (let row = first + 1; row < index.offsets[i + 1]; row++) {
          best = Math.max(best, rowSimilarity(index, row, vector));
        }
        const score =
          WHOLE_NODE_WEIGHT * whole + (1 - WHOLE_NODE_WEIGHT) * best + WORD_MATCH_BONUS * words[i];
        hits.push({ node: i, score });
      }
      hits.sort(byScore);
      // A topic whose name is the query scores close to 1. It must not set the
      // bar for the pages, or it would be the only result.
      const best = hits.find((hit) => nodes[hit.node].kind !== "topic")?.score ?? 0;
      const floor = Math.max(MIN_SEMANTIC_SCORE, best * MIN_SHARE_OF_BEST);
      return hits.filter((hit) => hit.score >= floor).slice(0, MAX_HITS);
    },
  };
}
