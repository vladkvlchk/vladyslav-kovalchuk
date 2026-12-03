/**
 * Topics for the knowledge graph at /graph.
 *
 * A page gets its topics from two places: the `techStack` / `tags` it already
 * declares in its own data file, and the subject areas listed here. Keys are
 * `<kind>/<slug>`; the build fails on a key that matches no page, so this
 * file cannot drift from the content unnoticed.
 */
export const pageTopics: Record<string, string[]> = {
  "post/unix-domain-sockets-vs-tcp": [
    "Unix sockets",
    "Benchmarking",
    "Performance",
    "nginx",
    "Node.js",
    "Next.js",
    "PostgreSQL",
    "Redis",
    "Headless Chrome",
  ],
  "post/tanstack-query-zustand-state-separation": [
    "React",
    "State management",
    "TanStack Query",
    "Zustand",
    "Caching",
  ],
  "post/race-conditions-in-react-state": [
    "React",
    "State management",
    "Race conditions",
    "TanStack Query",
  ],
  "post/stop-using-usememo-everywhere": ["React", "Performance", "Profiling"],
  "case/hosted-card-fields": ["Security", "Testing", "Accessibility", "Payments"],
  "case/trading-ui-irreversible-actions": [
    "State management",
    "State machines",
    "Web3",
    "Trading",
  ],
  "case/ascii-video-portfolio-background": ["Performance", "Video"],
  "case/hyperliquid-asset-router": ["State machines", "Web3", "Trading", "Graph algorithms"],
  "case/onchain-indexer-zero-eth-calls": ["Event sourcing", "Web3", "Testing"],
  "skill/redesign-video": ["Video", "AI agents", "Design"],
  "project/a-port": ["AI agents", "Vector search", "Web3"],
};

/**
 * Spellings that mean the same topic, keyed in lower case. A trailing version
 * number ("React 19", "Node 20") is dropped before the lookup, and two labels
 * that differ only in letter case are merged without an entry here.
 */
export const topicAliases: Record<string, string> = {
  node: "Node.js",
  viem: "viem",
  ffmpeg: "FFmpeg",
  "claude code skill": "Claude Code",
};
