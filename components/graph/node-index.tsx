"use client";

import { useMemo } from "react";
import type { GraphNode } from "@/lib/knowledge-graph/types";
import { NodeRow, TopicChip, type NodeActions } from "./node-row";
import { isPage } from "./node-text";
import type { Relations } from "./relations";

const GROUPS: { family: GraphNode["family"]; title: string }[] = [
  { family: "case", title: "Case studies" },
  { family: "post", title: "Articles" },
  { family: "skill", title: "Skills and side projects" },
  { family: "profile", title: "Profiles" },
];

interface NodeIndexProps extends NodeActions {
  id: string;
  nodes: readonly GraphNode[];
  relations: Relations;
  selected: number | null;
}

/**
 * Every node of the graph as plain lists. The canvas cannot be read by a
 * screen reader or walked with a keyboard; this can, and it reaches the
 * same details.
 */
export function NodeIndex({ id, nodes, relations, selected, onSelect, onPreview }: NodeIndexProps) {
  const actions = { nodes, onSelect, onPreview };
  const groups = useMemo(
    () =>
      GROUPS.map((group) => ({
        ...group,
        pages: nodes.flatMap((node, index) =>
          isPage(node) && node.family === group.family ? [index] : []
        ),
      })),
    [nodes]
  );
  const topics = useMemo(
    () =>
      nodes
        .flatMap((node, index) => (node.kind === "topic" ? [index] : []))
        .sort((a, b) => nodes[a].title.localeCompare(nodes[b].title)),
    [nodes]
  );

  return (
    <nav id={id} aria-label="All pages, ideas, profiles and topics" className="min-h-0 overflow-y-auto overscroll-contain pb-1">
      {groups.map((group) => (
        <section key={group.family} className="mt-3 first:mt-0">
          <h2 className="px-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">{group.title}</h2>
          <ul className="mt-1">
            {group.pages.map((page) => (
              <li key={nodes[page].id}>
                <NodeRow {...actions} index={page} current={page === selected} />
                {relations.ideas[page].length > 0 && (
                  <ul className="mb-1 ml-[13px] border-l border-zinc-200 pl-1.5 dark:border-zinc-800">
                    {relations.ideas[page].map((idea) => (
                      <li key={nodes[idea].id}>
                        <NodeRow {...actions} index={idea} current={idea === selected} />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="mt-3">
        <h2 className="px-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">Topics</h2>
        <ul className="mt-1.5 flex flex-wrap gap-1.5 px-2">
          {topics.map((topic) => (
            <li key={nodes[topic].id} className="flex">
              <TopicChip {...actions} index={topic} current={topic === selected} />
            </li>
          ))}
        </ul>
      </section>
    </nav>
  );
}
