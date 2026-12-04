import type { GraphNode } from "@/lib/knowledge-graph/types";
import { GLYPH_BOX, SERVICE_GLYPHS } from "./service-glyphs";

const FILL: Record<GraphNode["family"], string> = {
  case: "bg-[var(--kg-case)]",
  post: "bg-[var(--kg-post)]",
  skill: "bg-[var(--kg-skill)]",
  profile: "bg-[var(--kg-ink)]",
  topic: "border-[1.5px] border-[var(--kg-topic)]",
};

/**
 * The mark a node has in the graph, for lists and the legend: a dot in the
 * colour of its family, smaller for an idea inside a page, a ring for a topic.
 * A profile wears the mark of its service.
 */
export function NodeMark({
  family,
  small = false,
  service,
}: {
  family: GraphNode["family"];
  small?: boolean;
  service?: GraphNode["service"];
}) {
  if (service) {
    return (
      <svg
        aria-hidden
        viewBox={`0 0 ${GLYPH_BOX} ${GLYPH_BOX}`}
        className="size-3 shrink-0 fill-[var(--kg-ink)]"
      >
        <path d={SERVICE_GLYPHS[service].path} />
      </svg>
    );
  }
  return (
    <span aria-hidden className="inline-flex size-3 shrink-0 items-center justify-center">
      <span className={`rounded-full ${small ? "size-1.5" : "size-2.5"} ${FILL[family]}`} />
    </span>
  );
}
