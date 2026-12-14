import type { Metadata } from "next";
import { getImageProps } from "next/image";
import { GraphExplorer } from "@/components/graph/graph-explorer";
import type { Thumbnails } from "@/components/graph/node-pictures";
import { getKnowledgeGraph } from "@/lib/knowledge-graph/build";
import type { KnowledgeGraph } from "@/lib/knowledge-graph/types";

export const metadata: Metadata = {
  title: "Knowledge graph",
  description:
    "Every case study and article on this site as one 3D map: pages, the ideas inside them and their topics, with search by meaning.",
  // Unlisted for now: no page links here, and search engines are asked to skip it.
  // When the link goes into the header and the footer, remove this line and
  // add /graph to app/sitemap.ts.
  robots: { index: false },
};

/** The widest a node picture gets on the page, in CSS pixels. */
const THUMBNAIL_WIDTH = 320;

/**
 * A small copy of every picture that a node wears, from the image optimizer.
 * The originals are full screenshots: far more pixels than a node shows.
 */
function thumbnailsOf(graph: KnowledgeGraph): Thumbnails {
  const thumbnails: Record<string, Thumbnails[string]> = {};
  for (const { image } of graph.nodes) {
    for (const path of image ? [image.src, image.dark] : []) {
      if (!path || thumbnails[path]) continue;
      // Only the width picks the copies: the optimizer keeps the proportions of the picture.
      const { props } = getImageProps({ src: path, alt: "", width: THUMBNAIL_WIDTH, height: THUMBNAIL_WIDTH });
      thumbnails[path] = { src: props.src, srcSet: props.srcSet };
    }
  }
  return thumbnails;
}

export default function GraphPage() {
  const graph = getKnowledgeGraph();
  return (
    <>
      <GraphExplorer graph={graph} thumbnails={thumbnailsOf(graph)} />
      <noscript>
        <p className="absolute inset-x-0 bottom-24 z-40 text-center text-sm text-zinc-500">
          The graph needs JavaScript. The same pages are listed under Cases and Blog.
        </p>
      </noscript>
    </>
  );
}
