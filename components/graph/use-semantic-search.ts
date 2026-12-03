import { useCallback, useEffect, useRef, useState } from "react";
import { loadStaticModel } from "@/lib/embedding/static-model";
import type { SemanticSearch } from "@/lib/knowledge-graph/search";
import { decodeSearchIndex } from "@/lib/knowledge-graph/search-index";
import type { KnowledgeGraph, SearchAsset } from "@/lib/knowledge-graph/types";

/**
 * Search by meaning needs two files: the embedding model and the vectors of
 * the nodes. Together they are a few megabytes, so they are not part of the
 * page: they are fetched the first time the visitor reaches for the search
 * box. Until they arrive the search matches words.
 */

type State =
  | { status: "idle" | "error"; progress: 0; semantic: null }
  | { status: "loading"; progress: number; semantic: null }
  | { status: "ready"; progress: 1; semantic: SemanticSearch };

const IDLE: State = { status: "idle", progress: 0, semantic: null };

/** Downloads a file and reports how many bytes have arrived so far. */
async function download(
  asset: SearchAsset,
  signal: AbortSignal,
  onBytes: (count: number) => void
): Promise<ArrayBuffer> {
  const response = await fetch(asset.url, { signal });
  if (!response.ok) throw new Error(`${asset.url} answered ${response.status}`);
  if (!response.body) return response.arrayBuffer();

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    onBytes(value.byteLength);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

export function useSemanticSearch(assets: KnowledgeGraph["search"]) {
  const [state, setState] = useState<State>(IDLE);
  const request = useRef<AbortController | null>(null);

  // Leaving the page cancels a download that is still running.
  const cancel = useCallback(() => request.current?.abort(), []);
  useEffect(() => cancel, [cancel]);

  /** Starts the download. Safe to call again: it does nothing while loading or once ready. */
  const load = useCallback(() => {
    if (request.current && !request.current.signal.aborted) return;
    const controller = new AbortController();
    request.current = controller;
    setState({ status: "loading", progress: 0, semantic: null });

    const total = assets.model.bytes + assets.index.bytes;
    let received = 0;
    let lastReport = 0;
    const onBytes = (count: number) => {
      received += count;
      // A state update for every network chunk would re-render dozens of times a second.
      const now = performance.now();
      if (now - lastReport < 100) return;
      lastReport = now;
      setState({ status: "loading", progress: Math.min(received / total, 0.99), semantic: null });
    };

    Promise.all([
      download(assets.model, controller.signal, onBytes),
      download(assets.index, controller.signal, onBytes),
    ])
      .then(([modelBytes, indexBytes]) => {
        const index = decodeSearchIndex(indexBytes);
        // After a deploy an open page can receive vectors built for another
        // list of nodes. Using them would return wrong results without a sign.
        if (index.version !== assets.version) {
          throw new Error("The search index belongs to another version of this page.");
        }
        setState({
          status: "ready",
          progress: 1,
          semantic: { model: loadStaticModel(modelBytes), index },
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        request.current = null;
        setState({ status: "error", progress: 0, semantic: null });
      });
  }, [assets]);

  return { ...state, load };
}
