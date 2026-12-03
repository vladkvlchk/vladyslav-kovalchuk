import type { GraphNode } from "@/lib/knowledge-graph/types";

/** The words the interface uses for each kind of node. */

export function isPage(node: GraphNode): boolean {
  return node.parent < 0 && node.kind !== "topic";
}

const KIND_NAME: Record<GraphNode["kind"], string> = {
  case: "Case study",
  post: "Article",
  skill: "Skill",
  project: "Side project",
  decision: "Decision",
  section: "Section",
  topic: "Topic",
};

/** "Case study", or "Decision in Hosted card fields" for an idea inside a page. */
export function describeNode(node: GraphNode, nodes: readonly GraphNode[]): string {
  const name = KIND_NAME[node.kind];
  if (node.parent < 0) return name;
  return `${name} ${node.kind === "section" ? "of" : "in"} ${nodes[node.parent].label}`;
}

const READ_ACTION: Record<GraphNode["kind"], string> = {
  case: "Read the case study",
  post: "Read the article",
  skill: "Open the skill",
  project: "Open the project",
  decision: "Read this decision",
  section: "Read this section",
  topic: "",
};

export function readAction(node: GraphNode): string {
  return READ_ACTION[node.kind];
}
