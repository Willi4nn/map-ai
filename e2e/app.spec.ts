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
