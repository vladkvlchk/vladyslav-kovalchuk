import { getSearchIndex } from "@/lib/knowledge-graph/build";

// Built once with the site. The page asks for it with `?v=<content hash>`,
// so a copy in a cache never goes stale.
export const dynamic = "force-static";

export function GET() {
  return new Response(getSearchIndex(), {
    headers: { "Content-Type": "application/octet-stream" },
  });
}
