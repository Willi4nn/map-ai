import { createHmac, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";

const MAIL = "http://127.0.0.1:54324/api/v1"; // caixa de e-mail do Supabase local

export const newEmail = () => `e2e-${randomUUID()}@example.com`;
export const newPassword = () => `senha ${randomUUID()}`;

type Mail = { ID: string; To: { Address: string }[] };

/** Espera o próximo e-mail com código. `used` guarda os que já foram lidos. */
const used = new Set<string>();
export async function readCode(email: string): Promise<string> {
  let code = "";
  await expect
    .poll(
      async () => {
        const query = encodeURIComponent(`to:"${email}"`);
        const list = await fetch(`${MAIL}/search?query=${query}`);
        const { messages } = (await list.json()) as { messages: Mail[] };
        for (const { ID, To } of messages) {
          if (used.has(ID) || To[0].Address !== email) continue;
          used.add(ID);
          const mail = await fetch(`${MAIL}/message/${ID}`);
          const { HTML } = (await mail.json()) as { HTML: string };
          code = HTML.match(/<strong>(\d{8})<\/strong>/)?.[1] ?? "";
          if (code) return code;
        }
        return "";
      },
      { message: `código para ${email}`, timeout: 15_000 },
    )
    .toMatch(/^\d{8}$/);
  return code;
}

/** Código do aplicativo autenticador (RFC 6238) para um segredo em base32. */
export function appCode(secret: string, now = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=+$/, "")]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  const offset = hash[19] & 15;
  const number = (hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(number).padStart(6, "0");
}

/** O Turnstile de teste sempre aprova, mas leva um instante. */
export async function submit(page: Page, button: string) {
  const form = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: button, exact: true }) });
  await expect(
    form.locator('input[name="cf-turnstile-response"]'),
  ).not.toHaveValue("");
  await form.getByRole("button", { name: button, exact: true }).click();
}

export async function fillLogin(page: Page, email: string, password: string) {
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await submit(page, "Entrar");
}

export const home = (page: Page) => page.getByText("Para revisar hoje");

/** Cria a conta pela tela, com o código do e-mail, e para na página inicial. */
export async function createAccount(page: Page) {
  const email = newEmail();
  const password = newPassword();
  await page.goto("/signup");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await submit(page, "Criar conta");
  await expect(page).toHaveURL(/\/verify/);
  await page.getByLabel("Código de 8 números").fill(await readCode(email));
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(home(page)).toBeVisible();
  return { email, password };
}

/** Simula a IA: devolve três galhos, no formato da rota de verdade. */
export async function mockBranches(page: Page, titles: string[]) {
  await page.route("/api/nodes/*/expand", (route) => {
    const parentId = new URL(route.request().url()).pathname.split("/")[3];
    const events = [
      ...titles.map((title, position) => ({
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
}

export async function createMap(page: Page, topic: string) {
  await page.getByLabel("Tema do mapa").fill(topic);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/m\/[\w-]+/);
  return new URL(page.url()).pathname;
}
