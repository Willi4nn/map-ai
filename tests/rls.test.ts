import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Usa o banco de verdade: precisa do Supabase local ligado e migrado.
if (!process.env.CI) process.loadEnvFile(".env.local");
const adminUrl = process.env.DATABASE_MIGRATION_URL ?? "";
for (const url of [adminUrl, process.env.DATABASE_URL ?? ""])
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw new Error("Este teste cria e apaga contas: só roda em banco local");

const { withUser } = await import("@/db/client");
const { maps, nodes, usageWindows } = await import("@/db/schema");
const { createMap, getExport, getMap, listMaps } = await import("@/data/maps");
const data = await import("@/data/nodes");

const admin = drizzle({ connection: { url: adminUrl, max: 1, ssl: false } });
const users: string[] = [];
async function newUser() {
  const sub = randomUUID();
  await admin.execute(sql`
    insert into auth.users (id, email, aud, role)
    values (${sub}, ${`rls-${sub}@example.com`}, 'authenticated', 'authenticated')`);
  users.push(sub);
  return { sub, aal: "aal1" };
}
async function newMap(user: { sub: string; aal: string }) {
  const created = await createMap(user, "Mapa secreto");
  if (!("id" in created)) throw new Error("sem cota");
  const map = await getMap(user, created.id);
  if (!map) throw new Error("sem mapa");
  return { id: map.id, root: map.branches[0].id };
}
const branch = (mapId: string, parentId: string, title = "Galho") => ({
  mapId,
  parentId,
  title,
  depth: 1,
});
const quiz = [{ question: "P?", options: ["certa", "errada"], answer: 0 }];

let owner: Awaited<ReturnType<typeof newUser>>;
let other: typeof owner;
let map: Awaited<ReturnType<typeof newMap>>;

beforeAll(async () => {
  owner = await newUser();
  other = await newUser();
  map = await newMap(owner);
  await data.saveLesson(owner, map.root, "Aula secreta");
  await data.saveQuiz(owner, map.root, quiz);
});
afterAll(async () => {
  for (const id of users)
    await admin.execute(sql`delete from auth.users where id = ${id}`);
});

describe("outra conta", () => {
  it("não lê mapa, aula, quiz nem exportação", async () => {
    expect(await listMaps(other)).toEqual([]);
    expect(await getMap(other, map.id)).toBeNull();
    expect(await getExport(other, map.id)).toBeNull();
    expect(await data.getContent(other, map.root)).toEqual({
      lesson: null,
      quiz: null,
      messages: [],
    });
    expect((await data.startLesson(other, map.root)).status).toBe("not_found");
    expect((await data.startCoverage(other, map.id)).status).toBe("not_found");
  });

  it("não grava no mapa alheio", async () => {
    const row = branch(map.id, map.root);
    expect(await data.saveBranches(other, map.id, [row])).toBe(false);
    expect(
      await data.addMainBranch(other, map.id, { title: "X", summary: "" }),
    ).toBeNull();
    expect(
      await data.gradeQuiz(other, map.root, ["certa"], new Date()),
    ).toBeNull();
    await expect(data.saveLesson(other, map.root, "X")).rejects.toThrow();
    await expect(data.saveQuiz(other, map.root, quiz)).rejects.toThrow();
    const asked = { content: "Oi?", askedAt: new Date() };
    await expect(
      data.saveAnswer(other, map.root, asked, "X"),
    ).rejects.toThrow();
  });

  it("nem com SQL direto altera, apaga ou cria em nome do dono", async () => {
    const changed = await withUser(other, (tx) =>
      tx
        .update(maps)
        .set({ title: "X" })
        .where(eq(maps.id, map.id))
        .returning(),
    );
    const removed = await withUser(other, (tx) =>
      tx.delete(maps).where(eq(maps.id, map.id)).returning(),
    );
    expect([changed, removed]).toEqual([[], []]);
    await expect(
      withUser(other, (tx) =>
        tx.insert(maps).values({ userId: owner.sub, title: "X", topic: "Xis" }),
      ),
    ).rejects.toThrow();
    // Id do próprio usuário, mas no mapa do outro: a chave composta barra.
    await expect(
      withUser(other, (tx) =>
        tx.insert(nodes).values(branch(map.id, map.root)),
      ),
    ).rejects.toThrow();
  });
});

it("segunda etapa: com aparelho cadastrado, aal1 não vê nem apaga nada", async () => {
  const user = await newUser();
  const own = await newMap(user);
  await admin.execute(sql`
    insert into auth.mfa_factors
      (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
    values (${randomUUID()}, ${user.sub}, 'x', 'totp', 'verified', now(), now())`);
  expect(await getMap(user, own.id)).toBeNull();
  await withUser(user, (tx) =>
    tx.execute(sql`select private.delete_own_account()`),
  );
  expect(await getMap({ ...user, aal: "aal2" }, own.id)).not.toBeNull();
});

it("cota: acaba, e ninguém mexe no próprio contador", async () => {
  const user = await newUser();
  const own = await newMap(user);
  const seen: string[] = [];
  // 21 e não 11: a janela de um minuto pode virar no meio do teste.
  for (let i = 0; i < 21 && !seen.includes("quota"); i++)
    seen.push((await data.startLesson(user, own.root)).status);
  expect(seen.filter((s) => s === "ok").length).toBeGreaterThanOrEqual(10);
  expect(seen.at(-1)).toBe("quota");
  await expect(
    withUser(user, (tx) => tx.update(usageWindows).set({ used: 0 })),
  ).rejects.toThrow();
});

describe("gravação", () => {
  it("duas abas: posições seguem em ordem, e o mapa sobe na lista", async () => {
    const user = await newUser();
    const first = await newMap(user);
    const second = await newMap(user);
    expect((await listMaps(user))[0].id).toBe(second.id);
    const rows = ["a", "b"].map((t) => branch(first.id, first.root, t));
    const saved = await Promise.all([
      data.saveBranches(user, first.id, rows),
      data.saveBranches(user, first.id, rows),
    ]);
    expect(saved).toEqual([true, true]);
    const after = await getMap(user, first.id);
    const positions = after?.branches
      .filter((b) => b.parentId)
      .map((b) => b.position);
    expect(positions).toEqual([0, 1, 2, 3]);
    expect((await listMaps(user))[0].id).toBe(first.id);
  });

  it("não passa de 300 galhos", async () => {
    const user = await newUser();
    const own = await newMap(user);
    const rows = (count: number) =>
      Array.from({ length: count }, () => branch(own.id, own.root));
    expect(await data.saveBranches(user, own.id, rows(297))).toBe(true);
    expect(await data.saveBranches(user, own.id, rows(3))).toBe(false);
    expect(await data.saveBranches(user, own.id, rows(2))).toBe(true);
  });

  it("corrige o quiz sem mandar o gabarito", async () => {
    const content = await data.getContent(owner, map.root);
    expect(JSON.stringify(content.quiz)).not.toContain("answer");
    const now = new Date();
    expect(await data.gradeQuiz(owner, map.root, ["x"], now)).toBe("stale");
    expect(
      await data.gradeQuiz(owner, map.root, ["errada"], now),
    ).toMatchObject({ results: [false], study: { status: "learning" } });
  });
});
