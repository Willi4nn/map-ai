import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const BRANCHES = ["Fase clara", "Fase escura", "Clorofila"];

// Nenhum teste chama a IA de verdade: o que não for simulado é barrado.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort());
});

test("sem sessão, vai para o login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await expect(
    page.getByRole("heading", { name: "Entrar no MapAI" }),
  ).toBeVisible();
});

test("senha errada não diz se a conta existe", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill("ninguem@example.com");
  await page.getByLabel("Senha").fill("senha-errada-1");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
});

test("cria conta, entra e gera um mapa", async ({ page }) => {
  await page.route("**/api/nodes/*/expand", (route) => {
    const parentId = new URL(route.request().url()).pathname.split("/")[3];
    const events = [
      ...BRANCHES.map((title, position) => ({
        type: "node",
        node: {
          id: randomUUID(),
          parentId,
          title,
          summary: `Resumo de ${title}`,
          position,
          status: "new",
        },
      })),
      { type: "done" },
    ];
    return route.fulfill({
      contentType: "application/x-ndjson",
      body: events.map((event) => `${JSON.stringify(event)}\n`).join(""),
    });
  });

  const email = `e2e-${randomUUID()}@example.com`;
  const password = randomUUID();
  await page.goto("/signup");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Criar conta" }).click();

  await expect(page.getByText("Cadastro recebido.")).toBeVisible();
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByText("Para revisar hoje")).toBeVisible();
  await page.getByLabel("Tema do mapa").fill("Fotossíntese");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/m\/[\w-]+/);
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await page.getByRole("button", { name: "Ver como lista" }).click();
  for (const title of BRANCHES)
    await expect(
      page.locator("[data-branch]", { hasText: title }),
    ).toBeVisible();
});
