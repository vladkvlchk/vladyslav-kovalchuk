import type { NextConfig } from "next";

// Both files are asked for with `?v=<content hash>`, so a browser may keep
// them for good: a new version has a new address.
const IMMUTABLE = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/embeddings/:path*", headers: IMMUTABLE },
      { source: "/graph/search-index", headers: IMMUTABLE },
    ];
  },
};

export default nextConfig;
