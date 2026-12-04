"use client";

import Link from "next/link";
import type { ReactNode, RefObject } from "react";
import type { GraphNode, NodeImage } from "@/lib/knowledge-graph/types";
import { NodeMark } from "./node-mark";
import type { Thumbnails } from "./node-pictures";
import { NodeRow, TopicChip, type NodeActions } from "./node-row";
import { describeNode, isIdea, readAction } from "./node-text";
import type { Relations } from "./relations";

interface NodeDetailsProps extends NodeActions {
  panelRef: RefObject<HTMLElement | null>;
  nodes: readonly GraphNode[];
  relations: Relations;
  thumbnails: Thumbnails;
  index: number;
  onClose(): void;
}

const COVER = "aspect-[16/10] w-full object-cover object-top";

/**
 * The picture of a page, as wide as the panel. It is the file that the graph
 * drew the node from, so the browser has it already. On a narrow screen the
 * sheet is too short for it.
 */
function Cover({ image, thumbnails }: { image: NodeImage; thumbnails: Thumbnails }) {
  const light = thumbnails[image.src];
  const dark = image.dark ? thumbnails[image.dark] : undefined;
  if (!light) return null;
  // Plain <img>: the optimizer made these copies already, and next/image would
  // ask for others. The title next to the picture says what it shows. A lazy
  // image that is not shown (the other theme, a narrow screen) is not downloaded.
  /* eslint-disable @next/next/no-img-element */
  return (
    <div className="mx-2 mt-3 overflow-hidden rounded-lg border border-zinc-200 max-md:hidden dark:border-zinc-800">
      <img
        src={light.src}
        srcSet={light.srcSet}
        alt=""
        loading="lazy"
        decoding="async"
        className={`${COVER} ${dark ? "dark:hidden" : ""}`}
      />
      {dark && (
        <img
          src={dark.src}
          srcSet={dark.srcSet}
          alt=""
          loading="lazy"
          decoding="async"
          className={`${COVER} hidden dark:block`}
        />
      )}
    </div>
  );
  /* eslint-enable @next/next/no-img-element */
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="px-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">{title}</h3>
      {note && <p className="px-2 text-xs text-zinc-400 dark:text-zinc-500">{note}</p>}
      <div className="mt-1.5">{children}</div>
    </section>
  );
}

const READ_LINK =
  "mt-4 ml-2 inline-flex h-9 items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-sm font-medium text-white transition-transform duration-150 ease-out active:scale-[0.97] dark:bg-zinc-100 dark:text-zinc-900";

/** The link that the whole page exists for: from a dot to the text behind it. */
function ReadLink({ node }: { node: GraphNode }) {
  if (!node.href) return null;
  if (!node.external) {
    return (
      <Link href={node.href} className={READ_LINK}>
        {readAction(node)}
      </Link>
    );
  }
  return (
    <a href={node.href} target="_blank" rel="noopener noreferrer" className={READ_LINK}>
      {readAction(node)}
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="size-3.5 fill-none stroke-current stroke-[1.75]"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 3h7v7M13 3 4 12" />
      </svg>
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/**
 * Everything about the selected node: what it is, the link to read it, and
 * the nodes around it. A side panel on a wide screen, a bottom sheet on a
 * narrow one.
 */
export function NodeDetails({
  panelRef,
  nodes,
  relations,
  thumbnails,
  index,
  onSelect,
  onPreview,
  onClose,
}: NodeDetailsProps) {
  const node = nodes[index];
  const actions = { nodes, onSelect, onPreview };
  const ideas = relations.ideas[index];
  const topics = relations.topics[index];
  const pages = relations.pages[index];
  const profiles = relations.profiles[index];

  return (
    <aside
      ref={panelRef}
      aria-label="Selected node"
      className="absolute z-30 overflow-y-auto overscroll-contain border-zinc-200 bg-background/90 p-3 backdrop-blur-md transition-[opacity,translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none dark:border-zinc-800 max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[50%] max-md:rounded-t-2xl max-md:border-t max-md:pb-5 max-md:starting:translate-y-4 md:top-4 md:right-4 md:max-h-[calc(100%-5.5rem)] md:w-[22rem] md:rounded-xl md:border md:starting:translate-x-2 starting:opacity-0"
    >
      <div className="flex items-start justify-between gap-3 pl-2">
        <p className="flex min-w-0 items-center gap-1.5 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
          <NodeMark family={node.family} small={isIdea(node)} service={node.service} />
          <span className="truncate">{describeNode(node, nodes)}</span>
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the details"
          className="-mt-0.5 -mr-0.5 flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-[color,background-color,transform] duration-150 ease-out hover:bg-zinc-100 hover:text-zinc-900 active:scale-[0.97] dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="size-3.5 fill-none stroke-current stroke-[1.75]"
            strokeLinecap="round"
          >
            <path d="m3.5 3.5 9 9m0-9-9 9" />
          </svg>
        </button>
      </div>

      {node.image && <Cover key={node.id} image={node.image} thumbnails={thumbnails} />}

      <h2
        className={`px-2 text-base leading-snug font-semibold text-balance text-zinc-900 dark:text-zinc-100 ${
          node.image ? "mt-3 max-md:mt-1.5" : "mt-1.5"
        }`}
      >
        {node.title}
      </h2>
      {node.excerpt && (
        <p className="mt-2 px-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          {node.excerpt}
        </p>
      )}
      <ReadLink node={node} />

      {node.parent >= 0 && (
        <Section title="Part of">
          <NodeRow {...actions} index={node.parent} />
        </Section>
      )}

      {ideas.length > 0 && (
        <Section title={node.kind === "post" ? "Sections" : "Decisions"}>
          <ul>
            {ideas.map((idea) => (
              <li key={nodes[idea].id}>
                <NodeRow {...actions} index={idea} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {pages.length > 0 && (
        <Section title={pages.length === 1 ? "One page on this topic" : `${pages.length} pages on this topic`}>
          <ul>
            {pages.map((page) => (
              <li key={nodes[page].id}>
                <NodeRow {...actions} index={page} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {topics.length > 0 && (
        <Section title="Topics">
          <ul className="flex flex-wrap gap-1.5 px-2">
            {topics.map((topic) => (
              <li key={nodes[topic].id} className="flex">
                <TopicChip {...actions} index={topic} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {profiles.length > 0 && (
        <Section title={profiles.length === 1 ? "Another profile" : "Other profiles"}>
          <ul>
            {profiles.map((profile) => (
              <li key={nodes[profile].id}>
                <NodeRow {...actions} index={profile} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {node.related.length > 0 && (
        <Section title="Closest in meaning on other pages" note="Picked by the search model, not by hand.">
          <ul>
            {node.related.map((other) => (
              <li key={nodes[other].id}>
                <NodeRow {...actions} index={other} withPage />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </aside>
  );
}
