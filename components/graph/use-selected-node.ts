import { useSyncExternalStore } from "react";

/**
 * The selected node lives in the URL hash (`/graph#case-hosted-card-fields`),
 * so a selection can be linked to and survives a reload. The hash is the
 * single source of truth; React reads it as an external store.
 */

const CHANGE_EVENT = "knowledge-graph:select";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function readHash(): string {
  const hash = window.location.hash.slice(1);
  try {
    return decodeURIComponent(hash);
  } catch {
    // A hand-typed hash like "#%E0%A4%A" is not valid percent-encoding.
    return hash;
  }
}

/** Id of the selected node, or "" when nothing is selected. */
export function useSelectedNodeId(): string {
  return useSyncExternalStore(subscribe, readHash, () => "");
}

export function setSelectedNodeId(id: string | null): void {
  if ((id ?? "") === readHash()) return;
  const url = id ? `#${id}` : window.location.pathname + window.location.search;
  // Replace, not push: stepping through nodes should not fill the Back button.
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
