/**
 * Measures the search of the knowledge graph on queries with known answers.
 *
 *   npx tsx scripts/evaluate-graph-search.ts            the summary
 *   npx tsx scripts/evaluate-graph-search.ts --misses   and every query whose answer is not first
 *
 * Run it from the project root after a change to `lib/knowledge-graph/search.ts`
 * or to the embedding model. After a new page, add queries for it here. The
 * weights and cut-offs in `search.ts` were chosen with these numbers.
 */
import fs from "node:fs";
import path from "node:path";
import { loadStaticModel } from "@/lib/embedding/static-model";
import { getKnowledgeGraph, getSearchIndex } from "@/lib/knowledge-graph/build";
import { createSearcher, type SemanticSearch } from "@/lib/knowledge-graph/search";
import { decodeSearchIndex } from "@/lib/knowledge-graph/search-index";

/** A query, and the ids of the pages that answer it. */
type Case = [query: string, pages: string[]];

/** Queries that share words with the page that answers them. */
const KEYWORD: Case[] = [
  ["state machine", ["case-trading-ui-irreversible-actions", "case-hyperliquid-asset-router"]],
  ["impossible states", ["case-trading-ui-irreversible-actions"]],
  ["race condition", ["post-race-conditions-in-react-state"]],
  [
    "how to avoid showing stale data",
    [
      "post-race-conditions-in-react-state",
      "post-tanstack-query-zustand-state-separation",
      "case-trading-ui-irreversible-actions",
    ],
  ],
  ["caching server data", ["post-tanstack-query-zustand-state-separation"]],
  ["is memoization worth it", ["post-stop-using-usememo-everywhere"]],
  ["react rendering performance", ["post-stop-using-usememo-everywhere"]],
  ["credit card form security", ["case-hosted-card-fields"]],
  ["iframe", ["case-hosted-card-fields"]],
  ["keyboard focus and screen readers", ["case-hosted-card-fields"]],
  ["mutation testing", ["case-hosted-card-fields"]],
  ["blockchain indexer", ["case-onchain-indexer-zero-eth-calls"]],
  ["event sourcing", ["case-onchain-indexer-zero-eth-calls"]],
  ["idempotency and exactly once processing", ["case-onchain-indexer-zero-eth-calls"]],
  ["database connection pooling", ["post-unix-domain-sockets-vs-tcp"]],
  ["nginx reverse proxy", ["post-unix-domain-sockets-vs-tcp"]],
  ["latency benchmark", ["post-unix-domain-sockets-vs-tcp"]],
  ["ffmpeg video pipeline", ["case-ascii-video-portfolio-background", "skill-redesign-video"]],
  ["canvas animation", ["case-ascii-video-portfolio-background"]],
  ["wallet signature", ["case-hyperliquid-asset-router"]],
  ["shortest path algorithm", ["case-hyperliquid-asset-router"]],
  ["optimistic updates", ["post-race-conditions-in-react-state"]],
  ["cancel a fetch request", ["post-race-conditions-in-react-state"]],
  ["before and after design video", ["skill-redesign-video"]],
  ["semantic search for AI agents", ["project-a-port"]],
  ["chain reorganization", ["case-onchain-indexer-zero-eth-calls"]],
  ["partial failure", ["case-trading-ui-irreversible-actions"]],
  ["CSS injection attack", ["case-hosted-card-fields"]],
  ["debounce search input", ["post-race-conditions-in-react-state"]],
  ["dark mode", ["case-ascii-video-portfolio-background"]],
  ["global state store", ["post-tanstack-query-zustand-state-separation"]],
  ["loading spinner", ["project-pixel-loaders"]],
  ["money and irreversible actions", ["case-trading-ui-irreversible-actions"]],
  ["bundle size and bandwidth", ["case-ascii-video-portfolio-background"]],
  ["rate limits on free api", ["case-onchain-indexer-zero-eth-calls"]],
  ["discriminated unions typescript", ["case-trading-ui-irreversible-actions"]],
  ["orderbook price estimate", ["case-trading-ui-irreversible-actions", "case-hyperliquid-asset-router"]],
  ["PCI compliance", ["case-hosted-card-fields"]],
  ["useEffect cleanup", ["post-race-conditions-in-react-state"]],
  ["claude code", ["skill-redesign-video"]],
];

/** Queries that say it in other words: a search that only matches words fails on most of these. */
const PARAPHRASE: Case[] = [
  ["responses arriving in the wrong order", ["post-race-conditions-in-react-state"]],
  ["user clicks the button twice quickly", ["post-race-conditions-in-react-state"]],
  ["premature optimization", ["post-stop-using-usememo-everywhere"]],
  ["when should I cache a computed value", ["post-stop-using-usememo-everywhere"]],
  ["keeping the interface in sync with the backend", ["post-tanstack-query-zustand-state-separation"]],
  ["protect payment details from malicious scripts", ["case-hosted-card-fields"]],
  ["moving between inputs with the keyboard", ["case-hosted-card-fields"]],
  ["tests that can never fail", ["case-hosted-card-fields"]],
  ["cutting the infrastructure bill", ["case-onchain-indexer-zero-eth-calls"]],
  ["processing the same message twice", ["case-onchain-indexer-zero-eth-calls"]],
  [
    "swapping tokens through an intermediate asset",
    ["case-hyperliquid-asset-router", "case-trading-ui-irreversible-actions"],
  ],
  ["is localhost networking slow", ["post-unix-domain-sockets-vs-tcp"]],
  ["text art made of characters", ["case-ascii-video-portfolio-background"]],
  ["battery drain from animations", ["case-ascii-video-portfolio-background"]],
  ["turn a screen into a clip for social media", ["skill-redesign-video"]],
  ["what happens when the server is down", ["case-onchain-indexer-zero-eth-calls"]],
  ["no way to undo", ["case-trading-ui-irreversible-actions"]],
  [
    "rounding numbers to the right precision",
    ["case-trading-ui-irreversible-actions", "case-hyperliquid-asset-router"],
  ],
  ["roll back a database transaction", ["case-onchain-indexer-zero-eth-calls"]],
  ["boolean flags for loading and error", ["case-trading-ui-irreversible-actions"]],
  ["private key stored in the browser", ["case-hyperliquid-asset-router"]],
  ["how fast is redis over a socket file", ["post-unix-domain-sockets-vs-tcp"]],
  ["measure before you optimize", ["post-stop-using-usememo-everywhere"]],
  ["server data versus interface data", ["post-tanstack-query-zustand-state-separation"]],
  ["rendering frames in parallel", ["skill-redesign-video"]],
];

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const graph = getKnowledgeGraph();
const { nodes } = graph;
const modelFile = path.join(process.cwd(), "public", graph.search.model.url.split("?")[0]);
const semantic: SemanticSearch = {
  model: loadStaticModel(toArrayBuffer(fs.readFileSync(modelFile))),
  index: decodeSearchIndex(toArrayBuffer(getSearchIndex())),
};
const searcher = createSearcher(nodes);

const known = new Set(nodes.map((node) => node.id));
for (const [query, pages] of [...KEYWORD, ...PARAPHRASE]) {
  for (const page of pages) {
    if (!known.has(page)) throw new Error(`"${query}" expects the page "${page}", which is not in the graph.`);
  }
}

/** The page a node belongs to: itself, or the page an idea is part of. */
function pageOf(index: number): string {
  const node = nodes[index];
  return node.parent >= 0 ? nodes[node.parent].id : node.id;
}

interface Score {
  first: number;
  top3: number;
  /** Mean reciprocal rank: 1 when every answer is first, 0.5 when every answer is second. */
  mrr: number;
  misses: string[];
}

function evaluate(cases: Case[], model: SemanticSearch | null): Score {
  let first = 0;
  let top3 = 0;
  let reciprocal = 0;
  const misses: string[] = [];
  for (const [query, pages] of cases) {
    // A topic is a fair result, but it belongs to no page: rank the rest.
    const hits = searcher.search(query, model).filter((hit) => nodes[hit.node].kind !== "topic");
    const rank = hits.findIndex((hit) => pages.includes(pageOf(hit.node)));
    if (rank === 0) first++;
    if (rank >= 0 && rank < 3) top3++;
    if (rank >= 0) reciprocal += 1 / (rank + 1);
    if (rank !== 0) {
      const top = hits[0] ? `, first is "${nodes[hits[0].node].title}"` : "";
      misses.push(`${query}: ${rank < 0 ? "not found" : `rank ${rank + 1}`}${top}`);
    }
  }
  return { first: first / cases.length, top3: top3 / cases.length, mrr: reciprocal / cases.length, misses };
}

const percent = (share: number) => `${Math.round(share * 100)}%`.padStart(5);

console.log(`${nodes.length} nodes, ${KEYWORD.length + PARAPHRASE.length} queries\n`);
console.log("search      queries      first  top 3    MRR");
for (const [name, model] of [["by words  ", null], ["by meaning", semantic]] as const) {
  const sets: [string, Case[]][] = [
    ["keyword   ", KEYWORD],
    ["paraphrase", PARAPHRASE],
    ["all       ", [...KEYWORD, ...PARAPHRASE]],
  ];
  for (const [label, cases] of sets) {
    const score = evaluate(cases, model);
    console.log(`${name}  ${label}  ${percent(score.first)}  ${percent(score.top3)}  ${score.mrr.toFixed(3)}`);
    if (model && label.trim() === "all" && process.argv.includes("--misses")) {
      console.log(`\n${score.misses.length} queries whose answer is not first:`);
      for (const miss of score.misses) console.log(`  ${miss}`);
    }
  }
}
