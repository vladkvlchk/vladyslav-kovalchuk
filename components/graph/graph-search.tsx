"use client";

import { useId, type KeyboardEvent, type RefObject } from "react";
import type { SearchHit } from "@/lib/knowledge-graph/search";
import type { GraphNode } from "@/lib/knowledge-graph/types";
import { NodeMark } from "./node-mark";
import { describeNode, isPage } from "./node-text";

/** Each of these finds its page by meaning: the page says the same thing in other words. */
const EXAMPLES = ["no way to undo", "API costs", "fake tests"];

interface GraphSearchProps {
  inputRef: RefObject<HTMLInputElement | null>;
  nodes: readonly GraphNode[];
  query: string;
  hits: readonly SearchHit[];
  /** Position in `hits` of the result the arrow keys are on. */
  activeHit: number;
  status: "idle" | "loading" | "ready" | "error";
  /** 0–1 while the search model downloads. */
  progress: number;
  showExamples: boolean;
  /** On a narrow screen, keep only the search box: something else needs the room. */
  dense: boolean;
  onQueryChange(query: string): void;
  onActiveHitChange(index: number): void;
  onPick(node: number): void;
  /** The visitor reached for the search box: time to fetch the search model. */
  onIntent(): void;
  onFocusChange(focused: boolean): void;
}

export function GraphSearch({
  inputRef,
  nodes,
  query,
  hits,
  activeHit,
  status,
  progress,
  showExamples,
  dense,
  onQueryChange,
  onActiveHitChange,
  onPick,
  onIntent,
  onFocusChange,
}: GraphSearchProps) {
  const listId = useId();
  const hasQuery = query.trim() !== "";
  const loading = status === "loading";

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (hits.length === 0) return;
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      onActiveHitChange((activeHit + step + hits.length) % hits.length);
    } else if (event.key === "Enter") {
      const hit = hits[activeHit];
      if (hit) onPick(hit.node);
    } else if (event.key === "Escape") {
      if (query !== "") onQueryChange("");
      else event.currentTarget.blur();
    }
  }

  return (
    // Only the list of results gives way when the card runs out of height.
    <div className={`group/search flex flex-col ${hasQuery ? "min-h-0" : "shrink-0"}`}>
      <div className="relative shrink-0">
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 fill-none stroke-zinc-400 stroke-[1.75] dark:stroke-zinc-500"
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" />
        </svg>
        <input
          ref={inputRef}
          type="search"
          name="q"
          role="combobox"
          aria-label="Search the graph by meaning"
          aria-expanded={hasQuery}
          aria-controls={listId}
          aria-activedescendant={hits[activeHit] ? `${listId}-${activeHit}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder="Search by meaning"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onFocus={() => {
            onIntent();
            onFocusChange(true);
          }}
          onBlur={() => onFocusChange(false)}
          onPointerEnter={onIntent}
          onKeyDown={onKeyDown}
          className={`h-10 w-full rounded-lg border border-zinc-200 bg-background pl-9 text-sm text-zinc-900 outline-none transition-colors duration-150 placeholder:text-zinc-400 focus-visible:border-zinc-500 dark:border-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:border-zinc-500 [&::-webkit-search-cancel-button]:appearance-none ${
            loading && !hasQuery ? "pr-24" : "pr-10"
          }`}
        />

        {hasQuery ? (
          <button
            type="button"
            aria-label="Clear the search"
            onClick={() => {
              onQueryChange("");
              inputRef.current?.focus();
            }}
            className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-500 transition-[color,background-color] duration-150 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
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
        ) : loading ? (
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-zinc-500 tabular-nums dark:text-zinc-400"
          >
            Loading {Math.round(progress * 100)}%
          </span>
        ) : (
          <kbd
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-zinc-200 px-1.5 font-sans text-xs leading-5 text-zinc-400 transition-opacity duration-150 group-focus-within/search:opacity-0 pointer-fine:block dark:border-zinc-700 dark:text-zinc-500"
          >
            /
          </kbd>
        )}

        {loading && (
          <span
            aria-hidden
            className="absolute inset-x-2 bottom-0 h-0.5 origin-left rounded-full bg-zinc-900 transition-transform duration-150 ease-linear dark:bg-zinc-100"
            style={{ transform: `scaleX(${progress})` }}
          />
        )}
      </div>

      <p role="status" className="sr-only">
        {loading && "Loading the search model. Until it arrives, the search matches words."}
        {status === "ready" && "Search by meaning is ready."}
      </p>
      {status === "error" && (
        <p className="mt-2 shrink-0 px-1 text-xs text-zinc-500 dark:text-zinc-400">
          The search model did not load, so the search matches words only.{" "}
          <button
            type="button"
            onClick={onIntent}
            className="underline underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            Try again
          </button>
        </p>
      )}

      {showExamples && (
        <p
          className={`mt-2.5 flex shrink-0 flex-wrap items-center gap-x-1.5 gap-y-1 px-1 text-xs text-zinc-500 dark:text-zinc-400 ${
            dense ? "max-md:hidden" : ""
          }`}
        >
          Try
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                onIntent();
                onQueryChange(example);
                inputRef.current?.focus();
              }}
              className="rounded-full border border-zinc-200 px-2 py-0.5 text-zinc-600 transition-[color,border-color,transform] duration-150 ease-out hover:border-zinc-400 hover:text-zinc-900 active:scale-[0.97] dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-zinc-100"
            >
              {example}
            </button>
          ))}
        </p>
      )}

      {/* On a narrow screen the results cover the graph, so they show only while the search has focus. */}
      <ul
        id={listId}
        role="listbox"
        aria-label="Search results"
        hidden={!hasQuery}
        // Keeps the focus in the input while a result is clicked.
        onMouseDown={(event) => event.preventDefault()}
        className="mt-2 min-h-0 overflow-y-auto overscroll-contain max-md:hidden max-md:group-focus-within/search:block"
      >
        {hits.map((hit, index) => {
          const node = nodes[hit.node];
          return (
            <li
              key={node.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeHit}
              onClick={() => onPick(hit.node)}
              onPointerMove={() => index !== activeHit && onActiveHitChange(index)}
              className="flex cursor-pointer items-baseline gap-2 rounded-md px-2 py-1.5 aria-selected:bg-zinc-100 dark:aria-selected:bg-zinc-800/80"
            >
              <span className="translate-y-px">
                <NodeMark family={node.family} small={!isPage(node) && node.kind !== "topic"} />
              </span>
              <span className="min-w-0">
                <span className="line-clamp-2 text-sm leading-snug text-zinc-800 dark:text-zinc-200">
                  {node.title}
                </span>
                <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
                  {describeNode(node, nodes)}
                </span>
              </span>
            </li>
          );
        })}
        {hasQuery && hits.length === 0 && (
          <li role="presentation" className="px-2 py-1.5 text-sm text-zinc-500 dark:text-zinc-400">
            Nothing here is close to “{query.trim()}”. Try other words.
          </li>
        )}
      </ul>
    </div>
  );
}
