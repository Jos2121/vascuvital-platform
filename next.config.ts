import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // SPEC.md §2: Docker multi-etapa optimizado para EasyPanel.
  output: "standalone",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
