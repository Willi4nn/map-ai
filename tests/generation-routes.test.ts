import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  start: vi.fn(),
  save: vi.fn(),
  model: { current: null as unknown },
}));

vi.mock("@/lib/auth", () => ({ getUser: mocks.getUser }));
vi.mock("@/ai/models", () => ({
  defaults: { timeout: { totalMs: 300 } },
  models: new Proxy({}, { get: () => mocks.model.current }),
}));
vi.mock("@/data/nodes", () => ({
  startExpansion: mocks.start,
  startLesson: mocks.start,
  startQuestion: mocks.start,
  startQuiz: mocks.start,
  startCoverage: mocks.start,
  saveBranches: (_: unknown, _map: string, rows: unknown) => mocks.save(rows),
  saveLesson: (_: unknown, id: string, text: string) => mocks.save(id, text),
  saveAnswer: (_: unknown, id: string, asked: unknown, text: string) =>
    mocks.save(id, asked, text),
  saveQuiz: (_: unknown, id: string, items: unknown) => mocks.save(id, items),
}));

// O tipo do Next muda a cada rota; no teste, todas são chamadas igual.
type Route = (
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) => Promise<Response>;
const expand: Route = (await import("@/app/api/nodes/[id]/expand/route"))
  .POST as never;
const lesson: Route = (await import("@/app/api/nodes/[id]/lesson/route"))
  .POST as never;
const question: Route = (await import("@/app/api/nodes/[id]/question/route"))
  .POST as never;
const quiz: Route = (await import("@/app/api/nodes/[id]/quiz/route"))
  .POST as never;

const coverage: Route = (await import("@/app/api/maps/[id]/coverage/route"))
  .POST as never;

const ID = "0b0e7f0e-6f0a-4c43-9d0e-3f0a4c439d0e";
const MAP = "1b0e7f0e-6f0a-4c43-9d0e-3f0a4c439d0e";
const usage = {
  inputTokens: {
    total: 1,
    noCache: 1,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

type Finish = "stop" | "length" | "content-filter" | "error";

/** A IA de mentira escreve `text` em pedaços e termina com `finish`. */
function aiWrites(text: string, finish: Finish = "stop", delay?: number) {
  const pieces = text.match(/[\s\S]{1,12}/g) ?? [];
  const model = new MockLanguageModelV4({
    doStream: async ({ abortSignal }) => {
      const stream = simulateReadableStream({
        initialDelayInMs: null, // null não espera; 0 custa 15 ms por pedaço no Windows
        chunkDelayInMs: delay ?? null,
        chunks: [
          { type: "text-start" as const, id: "1" },
          ...pieces.map((delta) => ({
            type: "text-delta" as const,
            id: "1",
            delta,
          })),
          { type: "text-end" as const, id: "1" },
          {
            type: "finish" as const,
            finishReason: { unified: finish, raw: undefined },
            usage,
          },
        ],
      });
      return {
        stream: abortSignal
          ? stream.pipeThrough(new TransformStream(), { signal: abortSignal })
          : stream,
      };
    },
  });
  mocks.model.current = model;
  return model;
}

const call = (route: Route, body?: unknown, signal?: AbortSignal, id = ID) =>
  route(
    new Request("http://localhost/api", {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    }),
    { params: Promise.resolve({ id }) },
  );
const linesOf = async (res: Response) =>
  (await res.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));

const elements = (list: unknown[]) => JSON.stringify({ elements: list });
const branches = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    title: `Galho ${i}`,
    summary: `Resumo ${i}`,
  }));
const questions = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    question: `Pergunta ${i}?`,
    correct: `CERTA ${i}`,
    wrong: ["Errada A", "Errada B", "Errada C"],
  }));

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.save.mockReset().mockResolvedValue(true);
  mocks.getUser.mockReset().mockResolvedValue({ sub: "u", aal: "aal1" });
  mocks.start.mockReset().mockResolvedValue({
    status: "ok",
    node: { id: ID, mapId: MAP, depth: 1 },
    room: 299,
    context: { path: ["Tema"], siblings: [], children: ["Já existe"] },
  });
});

describe("antes de gerar", () => {
  const routes: [string, Route][] = [
    ["expand", expand],
    ["lesson", lesson],
    ["question", question],
    ["quiz", quiz],
    ["coverage", coverage],
  ];

  it.each(routes)("%s: sem sessão é 401 e não toca no banco", async (_, r) => {
    mocks.getUser.mockResolvedValue(null);
    expect((await call(r, { question: "Por quê?" })).status).toBe(401);
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it.each(routes)("%s: id inválido é 400", async (_, r) => {
    const res = await call(r, { question: "Por quê?" }, undefined, "1 or 1=1");
    expect(res.status).toBe(400);
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it.each(
    routes,
  )("%s: cota, 404 e mapa cheio não chamam a IA", async (_, r) => {
    const model = aiWrites("");
    const resetsAt = new Date(Date.now() + 30_000).toISOString();
    const quota = { scope: "minute", limit: 10, resetsAt };
    const body = { question: "Por quê?" };

    mocks.start.mockResolvedValue({ status: "quota", quota });
    const res = await call(r, body);
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(25);
    expect(await res.json()).toEqual({ error: "quota", quota });

    mocks.start.mockResolvedValue({ status: "not_found" });
    expect((await call(r, body)).status).toBe(404);
    mocks.start.mockResolvedValue({ status: "limit" });
    expect((await call(r, body)).status).toBe(409);
    expect(model.doStreamCalls).toHaveLength(0);
  });

  it("pergunta vazia, longa ou sem corpo é 400 e não gasta cota", async () => {
    for (const body of [
      undefined,
      {},
      { question: " " },
      { question: "a".repeat(501) },
    ])
      expect((await call(question, body)).status).toBe(400);
    expect(mocks.start).not.toHaveBeenCalled();
  });
});

describe("aprofundar", () => {
  it("manda um galho por vez e grava tudo no fim", async () => {
    const model = aiWrites(elements(branches(3)));
    const lines = await linesOf(await call(expand));

    expect(lines.map((l) => l.type)).toEqual(["node", "node", "node", "done"]);
    expect(mocks.save).toHaveBeenCalledOnce();
    const rows = mocks.save.mock.calls[0][0];
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      id: lines[0].node.id,
      mapId: MAP,
      parentId: ID,
      depth: 2,
      position: 1, // depois do filho que já existia
      status: "new",
    });
    // A tela não recebe o que não usa, e o texto da pessoa vai em `prompt`.
    expect(lines[0].node).not.toHaveProperty("mapId");
    const [system, user] = model.doStreamCalls[0].prompt;
    expect(JSON.stringify(system)).not.toContain("Já existe");
    expect(JSON.stringify(user)).toContain("Já existe");
  });

  it("corta título e resumo longos sem derrubar a geração", async () => {
    aiWrites(elements([{ title: "t".repeat(500), summary: "s".repeat(900) }]));
    const lines = await linesOf(await call(expand));
    expect(lines.at(-1)).toEqual({ type: "done" });
    expect(lines[0].node.title).toHaveLength(80);
    expect(lines[0].node.summary).toHaveLength(300);
  });

  it("ignora o que passar de 7 galhos", async () => {
    aiWrites(elements(branches(12)));
    const lines = await linesOf(await call(expand));
    expect(lines).toHaveLength(8);
    expect(mocks.save.mock.calls[0][0]).toHaveLength(7);
  });

  it("quase cheio: só gera o que ainda cabe", async () => {
    mocks.start.mockResolvedValue({
      ...(await mocks.start()),
      room: 2,
    });
    aiWrites(elements(branches(5)));
    const lines = await linesOf(await call(expand));
    expect(lines).toHaveLength(3);
    expect(mocks.save.mock.calls[0][0]).toHaveLength(2);
  });

  it("outra aba encheu o mapa: termina em erro", async () => {
    aiWrites(elements(branches(3)));
    mocks.save.mockResolvedValue(false);
    const lines = await linesOf(await call(expand));
    expect(lines.at(-1)).toEqual({ type: "error" });
  });

  it.each([
    ["JSON quebrado", '{"elements":[{"title":"A","summary":"B"},{"tit', "stop"],
    ["campo faltando", elements([{ title: "Só título" }]), "stop"],
    ["lista vazia", elements([]), "stop"],
    ["texto cortado", elements(branches(3)).slice(0, -5), "length"],
  ] as const)("%s termina em erro e não grava", async (_, text, finish) => {
    aiWrites(text, finish);
    const lines = await linesOf(await call(expand));
    expect(lines.at(-1)).toEqual({ type: "error" });
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("falha ao gravar não vira sucesso", async () => {
    aiWrites(elements(branches(3)));
    mocks.save.mockRejectedValue(new Error("banco fora"));
    const lines = await linesOf(await call(expand));
    expect(lines.at(-1)).toEqual({ type: "error" });
  });

  it("API fora do ar termina em erro, sem o texto da pessoa no log", async () => {
    mocks.model.current = new MockLanguageModelV4({
      doStream: async () => {
        throw new Error("falhou com Já existe");
      },
    });
    const lines = await linesOf(await call(expand));
    expect(lines).toEqual([{ type: "error" }]);
    const logs = [
      ...vi.mocked(console.warn).mock.calls,
      ...vi.mocked(console.error).mock.calls,
    ];
    expect(logs.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).not.toContain("Já existe");
  });
});

describe.each([
  ["expand", expand, elements(branches(5))],
  ["lesson", lesson, "Uma aula que chega aos poucos, em pedaços."],
  ["question", question, "Uma resposta que chega aos poucos, em pedaços."],
  ["quiz", quiz, elements(questions(5))],
] as const)("%s", (_, route, text) => {
  const body = { question: "Por quê?" };

  it("recusa da IA avisa a tela e não grava", async () => {
    aiWrites(text, "content-filter");
    const lines = await linesOf(await call(route, body));
    expect(lines.at(-1)).toEqual({ type: "refused" });
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("cancelar no meio não grava", async () => {
    aiWrites(text, "stop", 5);
    const control = new AbortController();
    const res = await call(route, body, control.signal);
    const reader = res.body?.getReader();
    expect((await reader?.read())?.done).toBe(false); // já chegou alguma coisa
    control.abort();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("resposta cortada por tamanho não grava", async () => {
    aiWrites(text, "length");
    const lines = await linesOf(await call(route, body));
    expect(lines.at(-1)).toEqual({ type: "error" });
    expect(mocks.save).not.toHaveBeenCalled();
  });
});

describe("aula e pergunta", () => {
  it("a aula gravada é igual à que apareceu", async () => {
    const text = "### Luz\n\nA **clorofila** absorve luz.";
    aiWrites(text);
    const lines = await linesOf(await call(lesson));
    expect(lines.map((l) => l.text ?? "").join("")).toBe(text);
    expect(mocks.save).toHaveBeenCalledWith(ID, text);
  });

  it("aula em branco não grava", async () => {
    aiWrites("  \n ");
    const lines = await linesOf(await call(lesson));
    expect(lines.at(-1)).toEqual({ type: "error" });
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("a pergunta vai para a IA e é gravada com a resposta", async () => {
    const model = aiWrites("Porque refletem o verde.");
    await linesOf(await call(question, { question: "  Por que verde?  " }));
    expect(JSON.stringify(model.doStreamCalls[0].prompt[1])).toContain(
      "Por que verde?",
    );
    expect(mocks.save).toHaveBeenCalledWith(
      ID,
      { content: "Por que verde?", askedAt: expect.any(Date) },
      "Porque refletem o verde.",
    );
  });
});

describe("quiz", () => {
  it("guarda o gabarito no servidor e não manda para a tela", async () => {
    aiWrites(elements(questions(5)));
    const res = await call(quiz);
    const raw = await res.text();
    expect(raw).not.toMatch(/answer|correct|wrong/);

    const [, items] = mocks.save.mock.calls[0];
    expect(items).toHaveLength(5);
    for (const [i, item] of items.entries()) {
      expect(item.options).toHaveLength(4);
      expect(item.options[item.answer]).toBe(`CERTA ${i}`);
    }
  });

  it("sorteia o lugar da certa", async () => {
    const places = new Set<number>();
    for (let i = 0; i < 12; i++) {
      aiWrites(elements(questions(5)));
      await linesOf(await call(quiz));
      for (const item of mocks.save.mock.lastCall?.[1] ?? [])
        places.add(item.answer);
    }
    expect(places.size).toBe(4);
  });

  it("fica com 5 quando vêm mais e recusa quando vêm menos", async () => {
    aiWrites(elements(questions(8)));
    await linesOf(await call(quiz));
    expect(mocks.save.mock.calls[0][1]).toHaveLength(5);

    mocks.save.mockClear();
    aiWrites(elements(questions(3)));
    const lines = await linesOf(await call(quiz));
    expect(lines.at(-1)).toEqual({ type: "error" });
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("alternativa errada igual à certa é descartada", async () => {
    const list = questions(5);
    list[0].wrong = ["CERTA 0", "Outra", "Outra"];
    aiWrites(elements(list));
    await linesOf(await call(quiz));
    const [first] = mocks.save.mock.calls[0][1];
    expect(first.options.toSorted()).toEqual(["CERTA 0", "Outra"]);
  });
});

describe("o que falta no mapa", () => {
  beforeEach(() => {
    mocks.start.mockResolvedValue({
      status: "ok",
      context: {
        titles: [
          { level: 0, title: "Tema" },
          { level: 1, title: "Galho 0" },
        ],
      },
    });
  });

  it("sugere até 8, sem repetir o que já está no mapa, e não grava", async () => {
    const list = [...branches(12), { title: " galho 1 ", summary: "De novo" }];
    const model = aiWrites(elements(list));
    const lines = await linesOf(await call(coverage));

    expect(lines.at(-1)).toEqual({ type: "done" });
    const titles = lines.slice(0, -1).map((l) => l.suggestion.title);
    expect(titles).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((i) => `Galho ${i}`));
    expect(mocks.save).not.toHaveBeenCalled();
    expect(JSON.stringify(model.doStreamCalls[0].prompt)).toContain("Galho 0");
  });

  it("não falta nada: termina bem, com a lista vazia", async () => {
    aiWrites(elements([]));
    expect(await linesOf(await call(coverage))).toEqual([{ type: "done" }]);
  });

  it.each([
    ["recusa", elements(branches(2)), "content-filter", "refused"],
    ["corte", elements(branches(2)), "length", "error"],
    ["JSON quebrado", elements(branches(2)).slice(0, -20), "stop", "error"],
  ] as const)("%s não termina como pronto", async (_, text, finish, end) => {
    aiWrites(text, finish);
    expect((await linesOf(await call(coverage))).at(-1).type).toBe(end);
  });
});

describe("IA que não responde", () => {
  it("termina em erro sozinha e não grava", async () => {
    mocks.model.current = new MockLanguageModelV4({
      doStream: ({ abortSignal }) =>
        new Promise((_, reject) => {
          abortSignal?.addEventListener("abort", () =>
            reject(abortSignal.reason),
          );
        }),
    });
    expect(await linesOf(await call(expand))).toEqual([{ type: "error" }]);
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
