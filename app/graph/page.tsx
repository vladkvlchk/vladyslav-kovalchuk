import type { Metadata } from "next";
import { GraphExplorer } from "@/components/graph/graph-explorer";
import { getKnowledgeGraph } from "@/lib/knowledge-graph/build";

export const metadata: Metadata = {
  title: "Knowledge graph",
  description:
    "Every case study and article on this site as one 3D map: pages, the ideas inside them and their topics, with search by meaning.",
  // Unlisted for now: no page links here, and search engines are asked to skip it.
  // Remove this line when the link goes into the header and the footer.
  robots: { index: false },
};

export default function GraphPage() {
  return (
    <>
      <GraphExplorer graph={getKnowledgeGraph()} />
      <noscript>
        <p className="absolute inset-x-0 bottom-24 z-40 text-center text-sm text-zinc-500">
          The graph needs JavaScript. The same pages are listed under Cases and Blog.
        </p>
      </noscript>
    </>
  );
}
