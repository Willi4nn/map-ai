import { APICallError, simulateReadableStream, streamText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, expect, it, vi } from "vitest";
import { withBackup } from "@/ai/with-backup";

const usage = {
  inputTokens: {
    total: 1,
    noCache: 1,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};
const writes = (text: string) =>
  new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        initialDelayInMs: null,
        chunkDelayInMs: null,
        chunks: [
          { type: "stream-start" as const, warnings: [] },
          { type: "text-start" as const, id: "1" },
          ...[...text].map((delta) => ({
            type: "text-delta" as const,
            id: "1",
            delta,
          })),
          { type: "text-end" as const, id: "1" },
          {
            type: "finish" as const,
            finishReason: { unified: "stop" as const, raw: undefined },
            usage,
          },
        ],
      }),
    }),
  });
const failsWith = (statusCode: number) =>
  new MockLanguageModelV4({
    doStream: async () => {
      throw new APICallError({
        message: "x",
        statusCode,
        url: "x",
        requestBodyValues: {},
      });
    },
  });
/** Aceita o pedido, mas nunca escreve. */
const silent = () =>
  new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream({
        start: (c) => c.enqueue({ type: "stream-start", warnings: [] }),
      }),
    }),
  });

const read = async (
  model: ReturnType<typeof withBackup>,
  abortSignal?: AbortSignal,
) => {
  let text = "";
  const result = streamText({
    model,
    prompt: "oi",
    maxRetries: 0,
    abortSignal,
    onError: () => {},
  });
  for await (const piece of result.textStream) text += piece;
  return text;
};

beforeEach(() => {
  vi.spyOn(console, "warn").mockReset();
});

it("principal responde: o texto chega inteiro e o reserva não é usado", async () => {
  const backup = writes("reserva");
  expect(await read(withBackup(writes("principal"), backup, 200))).toBe(
    "principal",
  );
  expect(backup.doStreamCalls).toHaveLength(0);
});

it("principal calado: usa o reserva, e o próximo pedido nem espera", async () => {
  const main = silent();
  const model = withBackup(main, writes("reserva"), 50);
  expect(await read(model)).toBe("reserva");
  expect(await read(model)).toBe("reserva");
  expect(main.doStreamCalls).toHaveLength(1);
  expect(main.doStreamCalls[0].abortSignal?.aborted).toBe(true);
});

it.each([429, 500, 503])("erro %i: usa o reserva", async (status) => {
  const model = withBackup(failsWith(status), writes("reserva"), 200);
  expect(await read(model)).toBe("reserva");
});

it("chave errada não troca de modelo", async () => {
  const backup = writes("reserva");
  await read(withBackup(failsWith(400), backup, 200)).catch(() => {});
  expect(backup.doStreamCalls).toHaveLength(0);
});

it("a pessoa cancelou: não chama o reserva", async () => {
  const backup = writes("reserva");
  const main = new MockLanguageModelV4({
    doStream: ({ abortSignal }) =>
      new Promise((_, reject) => {
        abortSignal?.addEventListener("abort", () =>
          reject(abortSignal.reason),
        );
      }),
  });
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 30);
  await read(withBackup(main, backup, 5000), stop.signal).catch(() => {});
  expect(backup.doStreamCalls).toHaveLength(0);
});
