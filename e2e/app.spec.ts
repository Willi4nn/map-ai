import { expect, test } from "@playwright/test";
import { createAccount, createMap, mockBranches } from "./helpers";

const BRANCHES = ["Fase clara", "Fase escura", "Clorofila"];

// Nenhum teste chama a IA de verdade: o que não for simulado é barrado.
test.beforeEach(async ({ page }) => {
  await page.route("/api/**", (route) => route.abort());
});

test("sem sessão, vai para o login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await expect(
    page.getByRole("heading", { name: "Entrar no MapAI" }),
  ).toBeVisible();
});

test("cria conta, entra e gera um mapa", async ({ page }) => {
  await mockBranches(page, BRANCHES);
  await createAccount(page);
  await createMap(page, "Fotossíntese");

  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await page.getByRole("button", { name: "Ver como lista" }).click();
  for (const title of BRANCHES)
    await expect(
      page.locator("[data-branch]", { hasText: title }),
    ).toBeVisible();
});

test("sair do mapa durante a geração cancela o pedido", async ({ page }) => {
  await createAccount(page);
  await page.route("/api/nodes/*/expand", () => {}); // nunca responde
  const asked = page.waitForRequest("**/expand");
  const cancelled = page.waitForEvent("requestfailed", (request) =>
    request.url().endsWith("/expand"),
  );
  await createMap(page, "Fotossíntese");
  await asked;
  await expect(page.getByText("Gerando galhos…")).toBeVisible();
  await page.getByRole("link", { name: "Novo mapa" }).first().click();
  expect((await cancelled).failure()?.errorText).toContain("ABORTED");
});
