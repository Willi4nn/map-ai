import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": at("./src"),
      // No Next, "server-only" barra o uso no navegador; no teste, não faz nada.
      "server-only": at("./tests/empty.ts"),
    },
  },
  test: { include: ["src/**/*.test.ts", "tests/**/*.test.ts"] },
});
