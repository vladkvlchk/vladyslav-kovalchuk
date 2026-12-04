import type { ProfileService } from "@/data/profiles";

/**
 * The knowledge graph as the browser receives it. Everything in here is plain
 * JSON: the graph is built once on the server and passed to the client as
 * props.
 */

/**
 * What a node is. A `decision` and a `section` are one idea inside a page. A
 * `profile` is a page of mine on another site.
 */
export type NodeKind =
  | "case"
  | "post"
  | "skill"
  | "project"
  | "profile"
  | "decision"
  | "section"
  | "topic";

/** Which colour a node wears. An idea takes the family of its page. */
export type NodeFamily = "case" | "post" | "skill" | "profile" | "topic";

/**
 * - `part`     a page and one idea inside it
 * - `topic`    a page and a topic it is about
 * - `similar`  two nodes on different pages whose embeddings are close
 * - `profile`  two profiles: they are the same person's
 */
export type EdgeKind = "part" | "topic" | "similar" | "profile";

/** A picture of a page, as paths on this site. */
export interface NodeImage {
  src: string;
  /** Another picture for the dark theme, when the page has one. */
  dark?: string;
}

export interface GraphNode {
  id: string;
  kind: NodeKind;
  family: NodeFamily;
  title: string;
  /** Short form of the title, drawn next to the node. */
  label: string;
  /** One or two sentences shown when the node is selected. Empty for topics. */
  excerpt: string;
  /** Where the node can be read. Topics have no page of their own. */
  href: string | null;
  external: boolean;
  /** Index of the page this idea belongs to, or -1. */
  parent: number;
  /** Position in graph space; the layout fits inside the unit sphere. */
  x: number;
  y: number;
  z: number;
  /** Number of edges that touch the node. */
  degree: number;
  /** The nodes on other pages that are closest in meaning, nearest first. */
  related: number[];
  /** A picture of the page. The graph draws it in place of the dot. */
  image?: NodeImage;
  /** For a profile: the service it is on. The graph draws the mark of the service. */
  service?: ProfileService;
}

export interface GraphEdge {
  source: number;
  target: number;
  kind: EdgeKind;
}

/** A file the browser downloads the first time the visitor searches. */
export interface SearchAsset {
  url: string;
  bytes: number;
}

export interface KnowledgeGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  search: {
    /** Changes whenever the nodes or their vectors change. */
    version: string;
    /** The packed embedding model, to turn a query into a vector. */
    model: SearchAsset;
    /** The vectors of every node, to compare the query with. */
    index: SearchAsset;
  };
}
