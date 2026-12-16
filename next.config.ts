import type { NextConfig } from "next";

// Cabeceras de seguridad aplicadas a todas las respuestas. No afectan la lógica
// del panel ni de la API; solo endurecen el despliegue en producción.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // SPEC.md §2: Docker multi-etapa optimizado para EasyPanel.
  output: "standalone",
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  // Reduce el tamaño de `.next/standalone` excluyendo dependencias que no se
  // usan en runtime:
  //  - sharp/@img: el proyecto no usa `next/image` y la optimización está
  //    desactivada (`images.unoptimized`).
  //  - typescript: solo se necesita en build/typecheck, no en producción.
  outputFileTracingExcludes: {
    "*": [
      "./node_modules/@img/**/*",
      "./node_modules/sharp/**/*",
      "./node_modules/typescript/**/*",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
