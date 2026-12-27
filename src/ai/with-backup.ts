import "server-only";
import { APICallError, wrapLanguageModel } from "ai";

type Model = ReturnType<typeof wrapLanguageModel>;
type Stream = Awaited<ReturnType<Model["doStream"]>>["stream"];

const PAUSE = 5 * 60_000;

/** Falhas do lado do provedor, em que outro modelo pode responder. */
const isBusy = (error: unknown) =>
  APICallError.isInstance(error) &&
  (error.statusCode === 429 || (error.statusCode ?? 500) >= 500);

/** Lê até a IA começar a escrever e devolve o stream inteiro, sem perder nada. */
async function untilFirstText(stream: Stream): Promise<Stream> {
  const reader = stream.getReader();
  const seen: (Stream extends ReadableStream<infer Part> ? Part : never)[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (value) seen.push(value);
    if (value?.type === "error" && isBusy(value.error)) throw value.error;
    if (
      done ||
      !["stream-start", "response-metadata", "raw"].includes(value.type)
    )
      break;
  }
  return new ReadableStream({
    async pull(controller) {
      const next = seen.shift();
      if (next) return controller.enqueue(next);
      const { done, value } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel: (reason) => reader.cancel(reason),
  });
}

/**
 * Usa `main`; se ele não começar a escrever em `wait` ms, ou estiver sem
 * capacidade, usa `backup` e só volta a tentar o principal depois de 5 minutos.
 */
export function withBackup(main: Model, backup: Model, wait = 12_000) {
  let pausedUntil = 0;
  return wrapLanguageModel({
    model: main,
    middleware: {
      specificationVersion: "v4",
      async wrapStream({ params }) {
        if (Date.now() < pausedUntil) return backup.doStream(params);

        const late = new AbortController();
        const timer = setTimeout(() => late.abort(), wait);
        const signals = [late.signal, params.abortSignal ?? []].flat();
        const giveUp = new Promise<never>((_, reject) => {
          late.signal.addEventListener("abort", () =>
            reject(new Error("late")),
          );
        });
        try {
          const start = async () => {
            const result = await main.doStream({
              ...params,
              abortSignal: AbortSignal.any(signals),
            });
            return { ...result, stream: await untilFirstText(result.stream) };
          };
          return await Promise.race([start(), giveUp]);
        } catch (error) {
          if (params.abortSignal?.aborted) throw error; // a pessoa cancelou
          if (!late.signal.aborted && !isBusy(error)) throw error;
          pausedUntil = Date.now() + PAUSE;
          console.warn(
            "ai.backup",
            main.modelId,
            late.signal.aborted ? "demorou" : "sem capacidade",
          );
          return backup.doStream(params);
        } finally {
          clearTimeout(timer);
        }
      },
    },
  });
}
