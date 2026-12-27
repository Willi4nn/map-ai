import "server-only";
import type { FinishReason } from "ai";
import type { Quota } from "@/data/nodes";

type Refusal =
  | { status: "quota"; quota: Quota }
  | { status: "not_found" | "limit" | "no_lesson" };

const CODES = { quota: 429, not_found: 404, limit: 409, no_lesson: 422 };

export const fail = (status: number, error: string) =>
  Response.json({ error }, { status });

/** Resposta de quando a geração nem começa. */
export function refuse(start: Refusal) {
  if (start.status !== "quota") return fail(CODES[start.status], start.status);
  const { quota } = start;
  const wait = Math.ceil((Date.parse(quota.resetsAt) - Date.now()) / 1000);
  return Response.json(
    { error: "quota", quota },
    {
      status: CODES.quota,
      headers: { "Retry-After": String(Math.max(wait, 1)) },
    },
  );
}

type Generation = {
  req: Request;
  event: string;
  id: string;
  result: { finishReason: PromiseLike<FinishReason> };
  /** Lê a geração e manda cada pedaço para a tela. */
  receive: (send: (line: object) => void) => Promise<void>;
  /** Confere e grava. Só roda com a geração completa; false é "veio ruim". */
  save: () => Promise<boolean>;
};

/** Manda uma linha de JSON por pedaço e termina com done, refused ou error. */
export function streamGeneration(generation: Generation) {
  const { req, event, id, result, receive, save } = generation;
  const encoder = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (line: object) =>
        controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      let end: "done" | "refused" | "error" = "error";
      try {
        await receive(send);
        const finish = await result.finishReason;
        if (finish === "content-filter") end = "refused"; // a IA recusou o tema
        if (finish === "stop" && !req.signal.aborted && (await save()))
          end = "done";
        if (end !== "done") console.warn(event, id, finish);
      } catch (error) {
        const name = error instanceof Error ? error.name : "erro";
        if (!req.signal.aborted) console.error(event, id, name); // sem o texto da pessoa
      }
      if (req.signal.aborted) return; // a pessoa cancelou
      send({ type: end });
      controller.close();
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
