import type { KnowledgeGraph } from "@/lib/knowledge-graph/types";

/** What the lists beside the graph show: who belongs to whom. */
export interface Relations {
  /** For a page: the ideas inside it, in reading order. */
  ideas: number[][];
  /** For a page: its topics. */
  topics: number[][];
  /** For a topic: its pages. */
  pages: number[][];
}

export function buildRelations({ nodes, edges }: KnowledgeGraph): Relations {
  const ideas = nodes.map((): number[] => []);
  const topics = nodes.map((): number[] => []);
  const pages = nodes.map((): number[] => []);

  nodes.forEach((node, index) => {
    if (node.parent >= 0) ideas[node.parent].push(index);
  });
  for (const edge of edges) {
    if (edge.kind !== "topic") continue;
    const sourceIsTopic = nodes[edge.source].kind === "topic";
    const topic = sourceIsTopic ? edge.source : edge.target;
    const page = sourceIsTopic ? edge.target : edge.source;
    topics[page].push(topic);
    pages[topic].push(page);
  }
  return { ideas, topics, pages };
}
