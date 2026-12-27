import { expect, type Page, test } from "@playwright/test";
import {
  appCode,
  createAccount,
  createMap,
  fillLogin,
  home,
  mockBranches,
  newEmail,
  newPassword,
  readCode,
  submit,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.route("/api/**", (route) => route.abort());
});

const SECURITY = "/account/security";
const signOut = async (page: Page) => {
  await page.context().clearCookies();
  await page.goto("/login");
};

async function addDevice(page: Page, name: string): Promise<string> {
  await page.getByLabel("Nome do aparelho").fill(name);
  await page.getByRole("button", { name: "Cadastrar aparelho" }).click();
  const secret = await page.getByTestId("totp-secret").innerText();
  await page.getByLabel("Código de 6 números").last().fill(appCode(secret));
  await page.getByRole("button", { name: "Confirmar aparelho" }).click();
  await expect(
    page.getByRole("list", { name: "Aparelhos" }).getByText(name),
  ).toBeVisible();
  return secret;
}

test("cadastro: só entra depois do código, e a sessão fica fora do JavaScript", async ({
  page,
  context,
}) => {
  const email = newEmail();
  await page.goto("/signup");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(newPassword());
  await submit(page, "Criar conta");
  await expect(page).toHaveURL(/\/verify$/);
  expect(page.url()).not.toContain("example.com");

  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/verify");
  await page.getByLabel("Código de 8 números").fill("00000000");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Código errado ou vencido")).toBeVisible();
  await page.getByLabel("Código de 8 números").fill(await readCode(email));
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(home(page)).toBeVisible();

  const session = (await context.cookies()).filter((c) =>
    c.name.startsWith("sb-"),
  );
  expect(session.length).toBeGreaterThan(0);
  expect(session.every((c) => c.httpOnly && c.sameSite === "Lax")).toBe(true);
  expect(await page.evaluate(() => document.cookie)).not.toContain("sb-");
});

test("cadastro: e-mail que já tem conta vê a mesma tela", async ({ page }) => {
  const { email } = await createAccount(page);
  const seen: string[] = [];
  for (const address of [email, newEmail()]) {
    await signOut(page);
    await page.goto("/signup");
    await page.getByLabel("E-mail").fill(address);
    await page.getByLabel("Senha").fill(newPassword());
    await submit(page, "Criar conta");
    await expect(page).toHaveURL(/\/verify$/);
    seen.push((await page.locator("main").innerText()).replace(address, "X"));
  }
  expect(seen[0]).toBe(seen[1]);
});

test("login: senha errada e e-mail inexistente dão a mesma mensagem", async ({
  page,
}) => {
  const { email, password } = await createAccount(page);
  await signOut(page);
  for (const address of [email, newEmail()]) {
    await page.goto("/login");
    await fillLogin(page, address, "senha errada 123");
    await expect(page.getByText("E-mail ou senha inválidos.")).toBeVisible();
  }
  // Depois do erro, o Turnstile dá um código novo e a senha certa entra.
  await fillLogin(page, email, password);
  await expect(home(page)).toBeVisible();
});

test("login: next de outro site cai na página inicial", async ({ page }) => {
  const { email, password } = await createAccount(page);
  await signOut(page);
  await page.goto("/login?next=//mal.com");
  await fillLogin(page, email, password);
  await expect(home(page)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
});

test("recuperação: código e senha nova encerram as outras sessões", async ({
  page,
  browser,
}) => {
  const { email, password } = await createAccount(page);
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto("/login");
  await fillLogin(otherPage, email, password);
  await expect(home(otherPage)).toBeVisible();

  await signOut(page);
  await page.getByRole("link", { name: "Esqueci a senha" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await page.getByLabel("E-mail").fill(email);
  await submit(page, "Mandar código");
  await page.getByLabel("Código de 8 números").fill(await readCode(email));
  await page.getByRole("button", { name: "Continuar" }).click();
  const fresh = newPassword();
  await page.getByLabel("Senha nova").fill(fresh);
  await page.getByRole("button", { name: "Salvar senha" }).click();
  await expect(home(page)).toBeVisible();

  await otherPage.goto(SECURITY); // confere a sessão no Supabase
  await otherPage.getByRole("button", { name: "Entrar de novo" }).click();
  await expect(otherPage).toHaveURL(/\/login$/);
  await other.close();

  await signOut(page);
  await fillLogin(page, email, password);
  await expect(page.getByText("E-mail ou senha inválidos.")).toBeVisible();
  await fillLogin(page, email, fresh);
  await expect(home(page)).toBeVisible();
});

test("MFA: só com a senha, nenhum mapa aparece", async ({ page, baseURL }) => {
  await mockBranches(page, ["Fase clara"]);
  const { email, password } = await createAccount(page);
  const map = await createMap(page, "Mapa secreto");
  await expect(page.locator(".react-flow__node")).toHaveCount(2);

  await page.goto(SECURITY);
  const secret = await addDevice(page, "Celular");
  await expect(page.getByText("Cadastre um segundo aparelho")).toBeVisible();
  // Outro cadastro começa limpo, sem o aviso nem o QR code do anterior.
  await page.getByLabel("Nome do aparelho").fill("Reserva");
  await page.getByRole("button", { name: "Cadastrar aparelho" }).click();
  await expect(page.getByTestId("totp-secret")).not.toHaveText(secret);
  await expect(page.getByText("Aparelho cadastrado.")).toHaveCount(0);

  await signOut(page);
  await fillLogin(page, email, password);
  await expect(page).toHaveURL(/\/login\/mfa/);
  for (const path of ["/", map, SECURITY]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\/mfa/);
    await expect(page.getByText("Mapa secreto")).toHaveCount(0);
  }
  const exported = await page.request.get(`${baseURL}${map}/export`);
  expect(await exported.text()).not.toContain("Mapa secreto");

  await page.getByLabel("Código de 6 números").fill("000000");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Código errado ou vencido")).toBeVisible();
  // O Supabase não aceita duas vezes o mesmo código: usa o da próxima janela.
  await page
    .getByLabel("Código de 6 números")
    .fill(appCode(secret, Date.now() + 30_000));
  await page.getByRole("button", { name: "Continuar" }).click();
  // Volta para a última página pedida antes do código.
  await expect(page).toHaveURL(new RegExp(`${SECURITY}$`));
  // Os galhos simulados não vão para o banco: só a raiz volta.
  await page.goto(map);
  await expect(
    page.getByRole("heading", { name: "Mapa secreto", level: 1 }),
  ).toBeVisible();
});

test("conta: troca a senha e o e-mail", async ({ page }) => {
  const { email, password } = await createAccount(page);
  await page.goto(SECURITY);
  const fresh = newPassword();
  await page.getByLabel("Senha atual").fill("não é essa senha");
  await page.getByLabel("Senha nova").fill(fresh);
  await submit(page, "Trocar senha");
  await expect(page.getByText("A senha atual não está certa.")).toBeVisible();
  await page.getByLabel("Senha atual").fill(password);
  await page.getByLabel("Senha nova").fill(fresh);
  await submit(page, "Trocar senha");
  await expect(page.getByText("Senha trocada.")).toBeVisible();

  const changed = newEmail();
  await page.getByLabel("E-mail novo").fill(changed);
  // Pelo teclado: rolar e clicar no mesmo instante, ao lado do Turnstile, erra o alvo.
  await page.getByLabel("E-mail novo").press("Enter");
  await page.getByLabel("Código do e-mail atual").fill(await readCode(email));
  await page.getByLabel("Código do e-mail novo").fill("00000000");
  await page.getByRole("button", { name: "Confirmar troca" }).click();
  await expect(page.getByText("Código errado ou vencido")).toBeVisible();
  await expect(page.getByLabel("Código do e-mail atual")).toHaveCount(0);
  await page.getByLabel("Código do e-mail novo").fill(await readCode(changed));
  await page.getByRole("button", { name: "Confirmar troca" }).click();
  await expect(page.getByText("E-mail trocado.")).toBeVisible();
  await expect(page.getByText(`Hoje: ${changed}`)).toBeVisible();

  await signOut(page);
  await fillLogin(page, changed, fresh);
  await expect(home(page)).toBeVisible();
});

test("conta: excluir pede código e apaga o acesso", async ({ page }) => {
  await mockBranches(page, ["Fase clara"]);
  const { email, password } = await createAccount(page);
  await createMap(page, "Mapa que some");
  await expect(page.locator(".react-flow__node")).toHaveCount(2);

  await page.goto(SECURITY);
  await submit(page, "Quero excluir minha conta");
  await page.getByLabel("Código de 8 números").fill("00000000");
  await page.getByRole("button", { name: "Excluir para sempre" }).click();
  await expect(page.getByText("Código errado ou vencido")).toBeVisible();
  await page.getByLabel("Código de 8 números").fill(await readCode(email));
  await page.getByRole("button", { name: "Excluir para sempre" }).click();
  await expect(page).toHaveURL(/\/login/);
  await fillLogin(page, email, password);
  await expect(page.getByText("E-mail ou senha inválidos.")).toBeVisible();
});

test("Google: sai com PKCE e volta com erro sem quebrar", async ({ page }) => {
  let start = "";
  await page.route("**/auth/v1/authorize**", (route) => {
    start = route.request().url();
    return route.fulfill({ body: "tela do Google" });
  });
  await page.goto("/login?next=//mal.com");
  await page.getByRole("button", { name: "Continuar com o Google" }).click();
  await expect(page.getByText("tela do Google")).toBeVisible();
  const params = new URL(start).searchParams;
  expect(params.get("provider")).toBe("google");
  expect(params.get("code_challenge_method")).toBe("s256");
  expect(params.get("redirect_to")).toBe("http://localhost:3000/auth/callback");

  for (const query of ["?error=access_denied", "?code=inventado", ""]) {
    await page.goto(`/auth/callback${query}`);
    await expect(page).toHaveURL(/\/login\?erro=google$/);
    await expect(
      page.getByText("Não deu para entrar com o Google."),
    ).toBeVisible();
  }
});

test("senha nova sem código recente volta para a recuperação", async ({
  page,
}) => {
  const { email, password } = await createAccount(page);
  await signOut(page);
  await fillLogin(page, email, password);
  await expect(home(page)).toBeVisible();
  await page.goto("/forgot-password/new");
  await expect(page).toHaveURL(/\/forgot-password$/);
});
