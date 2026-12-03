"use client";

import type { GraphNode } from "@/lib/knowledge-graph/types";
import { NodeMark } from "./node-mark";
import { isPage } from "./node-text";

export interface NodeActions {
  /** Opens the details of a node. */
  onSelect(node: number): void;
  /** Points at a node in the graph without selecting it; `null` stops pointing. */
  onPreview(node: number | null): void;
}

interface NodeRowProps extends NodeActions {
  nodes: readonly GraphNode[];
  index: number;
  /** Adds a second line with the page an idea is from. */
  withPage?: boolean;
  current?: boolean;
}

/** One node as a line in a list: its mark, its title, and a click to open it. */
export function NodeRow({
  nodes,
  index,
  withPage = false,
  current = false,
  onSelect,
  onPreview,
}: NodeRowProps) {
  const node = nodes[index];
  return (
    <button
      type="button"
      aria-current={current ? "true" : undefined}
      onClick={() => onSelect(index)}
      onPointerEnter={(event) => event.pointerType === "mouse" && onPreview(index)}
      onPointerLeave={() => onPreview(null)}
      onFocus={() => onPreview(index)}
      onBlur={() => onPreview(null)}
      className="flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left transition-colors duration-150 hover:bg-zinc-100 aria-[current]:bg-zinc-100 dark:hover:bg-zinc-800/80 dark:aria-[current]:bg-zinc-800/80"
    >
      <span className="translate-y-px">
        <NodeMark family={node.family} small={!isPage(node) && node.kind !== "topic"} />
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 text-sm leading-snug text-zinc-800 dark:text-zinc-200">
          {node.title}
        </span>
        {withPage && node.parent >= 0 && (
          <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
            {nodes[node.parent].label}
          </span>
        )}
      </span>
    </button>
  );
}

/** A topic as a small pill. Topics have short names, so they flow in a row. */
export function TopicChip({
  nodes,
  index,
  current = false,
  onSelect,
  onPreview,
}: Omit<NodeRowProps, "withPage">) {
  return (
    <button
      type="button"
      aria-current={current ? "true" : undefined}
      onClick={() => onSelect(index)}
      onPointerEnter={(event) => event.pointerType === "mouse" && onPreview(index)}
      onPointerLeave={() => onPreview(null)}
      onFocus={() => onPreview(index)}
      onBlur={() => onPreview(null)}
      className="rounded-full border border-zinc-200 px-2 py-0.5 text-xs text-zinc-600 transition-[color,border-color,transform] duration-150 ease-out hover:border-zinc-400 hover:text-zinc-900 active:scale-[0.97] aria-[current]:border-zinc-900 aria-[current]:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-zinc-100 dark:aria-[current]:border-zinc-100 dark:aria-[current]:text-zinc-100"
    >
      {nodes[index].title}
    </button>
  );
}
