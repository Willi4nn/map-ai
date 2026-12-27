import type { NextConfig } from "next";

// A Content-Security-Policy (com nonce por requisição) fica em src/proxy.ts.
const securityHeaders = [
  // Sem includeSubDomains/preload: só ative quando todo subdomínio usar HTTPS.
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

// cacheComponents fica desligado: o shell estático não recebe o nonce da CSP.
const nextConfig: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  // Sem isso o banco falha com "no transport".
  serverExternalPackages: ["drizzle-orm"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
