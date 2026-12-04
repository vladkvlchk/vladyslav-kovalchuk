"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createSearcher } from "@/lib/knowledge-graph/search";
import type { KnowledgeGraph } from "@/lib/knowledge-graph/types";
import { createGraphRenderer, type Box, type GraphRenderer } from "./graph-renderer";
import { GraphSearch } from "./graph-search";
import { NodeDetails } from "./node-details";
import { NodeIndex } from "./node-index";
import { NodeMark } from "./node-mark";
import type { Thumbnails } from "./node-pictures";
import { isIdea, isPage } from "./node-text";
import { buildRelations } from "./relations";
import { setSelectedNodeId, useSelectedNodeId } from "./use-selected-node";
import { useSemanticSearch } from "./use-semantic-search";

/** From this width up the details are a side panel; below it, a bottom sheet. Tailwind's `md`. */
const WIDE_LAYOUT = 768;
/** The graph keeps clear of the search card only while this much width is left for it. */
const MIN_GRAPH_WIDTH = 440;
const ZOOM_STEP = 0.75;

const CONTROL =
  "flex size-9 items-center justify-center rounded-lg border border-zinc-200 bg-background/85 text-zinc-600 backdrop-blur-sm transition-[color,border-color,transform] duration-150 ease-out hover:border-zinc-300 hover:text-zinc-900 active:scale-[0.97] dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-zinc-100";

function isWide(): boolean {
  return window.matchMedia(`(min-width: ${WIDE_LAYOUT}px)`).matches;
}

/** Where an element sits inside `root`. Offsets ignore transforms, so an enter animation does not move the box. */
function boxWithin(root: HTMLElement, element: HTMLElement): Box {
  let left = 0;
  let top = 0;
  for (let part: Element | null = element; part instanceof HTMLElement && part !== root; part = part.offsetParent) {
    left += part.offsetLeft;
    top += part.offsetTop;
  }
  return [left, top, left + element.offsetWidth, top + element.offsetHeight];
}

/**
 * The page at /graph: the canvas, and around it the three ways to pick a node.
 * Click it in the graph, find it by meaning, or browse the plain list.
 */
export function GraphExplorer({ graph, thumbnails }: { graph: KnowledgeGraph; thumbnails: Thumbnails }) {
  const { nodes } = graph;
  const indexId = useId();

  const indexById = useMemo(() => new Map(nodes.map((node, index) => [node.id, index])), [nodes]);
  const relations = useMemo(() => buildRelations(graph), [graph]);
  const searcher = useMemo(() => createSearcher(nodes), [nodes]);
  // A profile is a page on another site: it is in the graph, but not in this count.
  const pageCount = useMemo(
    () => nodes.filter((node) => isPage(node) && node.kind !== "profile").length,
    [nodes]
  );
  const ideaCount = useMemo(() => nodes.filter(isIdea).length, [nodes]);

  const selected = indexById.get(useSelectedNodeId()) ?? null;
  const [query, setQuery] = useState("");
  const [activeHit, setActiveHit] = useState(0);
  const [searchFocused, setSearchFocused] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  // A row under the pointer. It is tied to the selection it was made in: when
  // the selection changes the row may be gone without a "pointer leave".
  const [pointedRow, setPointedRow] = useState<{ node: number; during: number | null } | null>(null);
  const [explored, setExplored] = useState(false);

  const model = useSemanticSearch(graph.search);
  const hasQuery = query.trim() !== "";
  const hits = useMemo(
    () => (hasQuery ? searcher.search(query, model.semantic) : []),
    [hasQuery, query, searcher, model.semantic]
  );
  const mode = hasQuery ? "results" : browsing ? "index" : "idle";

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const rendererRef = useRef<GraphRenderer | null>(null);
  const idleCardHeight = useRef(0);

  // --- the canvas ------------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = createGraphRenderer(canvas, graph, {
      thumbnails,
      onSelect: (node) => setSelectedNodeId(node === null ? null : graph.nodes[node].id),
      onInteract: () => setExplored(true),
    });
    rendererRef.current = renderer;
    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, [graph, thumbnails]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.setSelected(selected);
    if (selected !== null) renderer.focusNode(selected);
  }, [selected, graph]);

  useEffect(() => {
    rendererRef.current?.setHits(hasQuery ? hits.map((hit) => hit.node) : null);
  }, [hits, hasQuery, graph]);

  // The graph points at the row under the pointer, or at the search result the
  // arrow keys are on.
  const rowPreview = pointedRow && pointedRow.during === selected ? pointedRow.node : null;
  const hitPreview = searchFocused && hasQuery ? (hits[activeHit]?.node ?? null) : null;
  const preview = rowPreview ?? hitPreview;
  useEffect(() => {
    rendererRef.current?.setPreview(preview);
  }, [preview, graph]);

  // The graph centres in the part of the canvas that the overlays leave free.
  const panelOpen = selected !== null;
  useEffect(() => {
    const root = rootRef.current;
    const card = cardRef.current;
    const footer = footerRef.current;
    if (!root || !card || !footer) return;

    const measure = () => {
      const panel = panelRef.current;
      // Labels stay out from under the card, the panel, the legend and the buttons.
      const overlays = [card, panel, ...footer.children].filter((part) => part instanceof HTMLElement);
      rendererRef.current?.setCovered(overlays.map((part) => boxWithin(root, part)));

      if (mode === "idle") idleCardHeight.current = card.offsetHeight;
      // The legend and the buttons along the bottom edge.
      const footerHeight = root.clientHeight - footer.offsetTop;
      if (root.clientWidth >= WIDE_LAYOUT) {
        const right = panel ? root.clientWidth - panel.offsetLeft : 0;
        // The card sits in a corner. The graph moves aside by the share of
        // the left edge that the card covers: all of it once the list is open.
        // Search results do not count, or the graph would shift at every key.
        const cardHeight = mode === "index" ? card.offsetHeight : idleCardHeight.current;
        const share = Math.min(1, (card.offsetTop + cardHeight) / root.clientHeight);
        const left = (card.offsetLeft + card.offsetWidth) * (share > 0.7 ? 1 : share);
        const fits = root.clientWidth - left - right >= MIN_GRAPH_WIDTH;
        rendererRef.current?.setInsets({ top: 0, right, bottom: footerHeight, left: fits ? left : 0 });
      } else {
        // The lists that open under the search box cover the graph for a
        // moment; only the closed card counts.
        const top = card.offsetTop + idleCardHeight.current;
        const bottom = panel ? root.clientHeight - panel.offsetTop : footerHeight;
        rendererRef.current?.setInsets({ top, right: 0, bottom, left: 0 });
      }
    };

    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(card);
    observer.observe(footer);
    if (panelRef.current) observer.observe(panelRef.current);
    measure();
    return () => observer.disconnect();
  }, [mode, panelOpen, graph]);

  // --- keyboard --------------------------------------------------------------
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "/") {
        event.preventDefault();
        inputRef.current?.focus();
      } else if (event.key === "Escape") {
        setSelectedNodeId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // --- actions ---------------------------------------------------------------
  const select = (node: number) => setSelectedNodeId(nodes[node].id);
  const pointAt = (node: number | null) =>
    setPointedRow(node === null ? null : { node, during: selected });

  /** A pick from one of the lists in the search card. */
  const pickFromCard = (node: number) => {
    select(node);
    if (isWide()) return;
    // On a narrow screen the lists cover the graph: step aside to show the node.
    inputRef.current?.blur();
    setBrowsing(false);
  };

  const changeQuery = (next: string) => {
    // A search starts from the whole graph, so that no result is out of view.
    if (!hasQuery && next.trim() !== "") rendererRef.current?.showAll();
    setQuery(next);
    setActiveHit(0);
  };

  const toggleIndex = () => {
    if (mode === "index") setBrowsing(false);
    else {
      changeQuery("");
      setBrowsing(true);
    }
  };

  return (
    <div ref={rootRef} className="kg relative h-full overflow-hidden">
      <canvas
        ref={canvasRef}
        aria-hidden
        className="absolute inset-0 size-full touch-none select-none"
      />

      <div
        ref={cardRef}
        className="absolute top-3 left-3 z-20 flex max-h-[calc(100%-1.5rem)] w-[calc(100%-1.5rem)] flex-col rounded-xl border border-zinc-200 bg-background/85 p-3 backdrop-blur-md md:top-4 md:left-4 md:max-h-[calc(100%-5.5rem)] md:w-80 dark:border-zinc-800"
      >
        {/* On a narrow screen an open node needs the room: only the search box stays. */}
        <div className={`shrink-0 ${panelOpen ? "max-md:hidden" : ""}`}>
          <div className="flex items-baseline justify-between gap-3 px-1">
            <h1 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Knowledge graph</h1>
            <button
              type="button"
              aria-expanded={mode === "index"}
              aria-controls={indexId}
              onClick={toggleIndex}
              className="flex items-center gap-1 rounded text-xs text-zinc-500 transition-colors duration-150 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              {mode === "index" ? "Hide the list" : "Browse all"}
              <svg
                aria-hidden
                viewBox="0 0 16 16"
                className={`size-3 fill-none stroke-current stroke-[1.75] ${mode === "index" ? "rotate-180" : ""}`}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m4 6 4 4 4-4" />
              </svg>
            </button>
          </div>
          <p className="mt-1 mb-3 px-1 text-[13px] leading-snug text-zinc-500 dark:text-zinc-400">
            {pageCount} pages and the {ideaCount} ideas inside them. Related ones sit close together.
          </p>
        </div>

        <GraphSearch
          inputRef={inputRef}
          nodes={nodes}
          query={query}
          hits={hits}
          activeHit={activeHit}
          status={model.status}
          progress={model.progress}
          showExamples={mode === "idle"}
          dense={panelOpen}
          onQueryChange={changeQuery}
          onActiveHitChange={setActiveHit}
          onPick={pickFromCard}
          onIntent={model.load}
          onFocusChange={setSearchFocused}
        />

        {mode === "index" && (
          <div className="mt-3 flex min-h-0 flex-col border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <NodeIndex
              id={indexId}
              nodes={nodes}
              relations={relations}
              selected={selected}
              onSelect={pickFromCard}
              onPreview={pointAt}
            />
          </div>
        )}
      </div>

      <div
        ref={footerRef}
        className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex items-end justify-between gap-3 md:inset-x-4 md:bottom-4"
      >
        <div className="min-w-0">
          {/* How to move the graph. It folds away once the visitor has done it. */}
          <div
            aria-hidden
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
              explored ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]"
            }`}
          >
            <p className="overflow-hidden px-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="block pb-1.5 pointer-coarse:hidden">
                Drag to rotate, scroll to zoom, click a dot to read.
              </span>
              <span className="hidden pb-1.5 pointer-coarse:block">
                Drag to rotate, pinch to zoom, tap a dot to read.
              </span>
            </p>
          </div>
          <ul
            aria-label="Legend"
            className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-background/70 px-2 py-1 text-xs text-zinc-600 backdrop-blur-sm dark:text-zinc-300"
          >
            <li className="flex items-center gap-1.5">
              <NodeMark family="case" /> Case study
            </li>
            <li className="flex items-center gap-1.5">
              <NodeMark family="post" /> Article
            </li>
            <li className="flex items-center gap-1.5">
              <NodeMark family="skill" /> Skill or project
            </li>
            <li className="flex items-center gap-1.5">
              <NodeMark family="topic" /> Topic
            </li>
            <li className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
              <span aria-hidden className="size-2.5 rounded-full bg-zinc-400 dark:bg-zinc-500" />
              page
              <span aria-hidden className="ml-1.5 size-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500" />
              idea inside it
            </li>
          </ul>
        </div>

        <div className="pointer-events-auto flex shrink-0 gap-1.5">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => rendererRef.current?.zoomBy(ZOOM_STEP)}
            className={CONTROL}
          >
            <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 fill-none stroke-current stroke-[1.75]" strokeLinecap="round">
              <path d="M8 3v10M3 8h10" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => rendererRef.current?.zoomBy(1 / ZOOM_STEP)}
            className={CONTROL}
          >
            <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 fill-none stroke-current stroke-[1.75]" strokeLinecap="round">
              <path d="M3 8h10" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Show the whole graph"
            onClick={() => rendererRef.current?.showAll()}
            className={CONTROL}
          >
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="size-3.5 fill-none stroke-current stroke-[1.75]"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
            </svg>
          </button>
        </div>
      </div>

      {selected !== null && (
        <NodeDetails
          panelRef={panelRef}
          nodes={nodes}
          relations={relations}
          thumbnails={thumbnails}
          index={selected}
          onSelect={select}
          onPreview={pointAt}
          onClose={() => setSelectedNodeId(null)}
        />
      )}

      <p role="status" className="sr-only">
        {selected !== null && `Details shown for: ${nodes[selected].title}`}
      </p>
    </div>
  );
}
