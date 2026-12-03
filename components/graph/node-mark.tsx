import type { GraphNode } from "@/lib/knowledge-graph/types";

const FILL: Record<GraphNode["family"], string> = {
  case: "bg-[var(--kg-case)]",
  post: "bg-[var(--kg-post)]",
  skill: "bg-[var(--kg-skill)]",
  topic: "border-[1.5px] border-[var(--kg-topic)]",
};

/**
 * The mark a node has in the graph, for lists and the legend: a dot in the
 * colour of its family, smaller for an idea inside a page, a ring for a topic.
 */
export function NodeMark({
  family,
  small = false,
}: {
  family: GraphNode["family"];
  small?: boolean;
}) {
  return (
    <span aria-hidden className="inline-flex size-3 shrink-0 items-center justify-center">
      <span className={`rounded-full ${small ? "size-1.5" : "size-2.5"} ${FILL[family]}`} />
    </span>
  );
}
