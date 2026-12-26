import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // The photos in public/ are served as they are. In Next 15, `next start` never answers again
    // for an optimized image once a visitor leaves while it is first being made:
    // https://github.com/vercel/next.js/issues/96538 (still there in 15.5.31).
    unoptimized: true,
  },
};

export default nextConfig;
