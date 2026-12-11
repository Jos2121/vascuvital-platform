import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // SPEC.md §2: Docker multi-etapa optimizado para EasyPanel.
  output: "standalone",
  images: {
    // Las imágenes son externas (imagenes.inspiramkt.agency); no se benefician
    // del optimizador de Next.js en este despliegue.
    unoptimized: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
