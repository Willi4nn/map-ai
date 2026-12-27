import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://localhost:3000";

// Usa o app do `pnpm dev`, com o Supabase local: os testes criam contas e mapas.
// Os testes do Vitest (*.test.ts) ficam de fora: aqui só entra o que está em e2e/.
export default defineConfig({
  testDir: "./e2e",
  forbidOnly: Boolean(process.env.CI),
  timeout: 60_000, // a primeira visita a cada tela compila a página
  expect: { timeout: 20_000 },
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    // No Windows, usa o Edge já instalado, sem baixar outro navegador.
    channel: process.platform === "win32" ? "msedge" : undefined,
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "pnpm dev",
    url: `${baseURL}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
