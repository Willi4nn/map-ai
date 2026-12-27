import { z } from "zod";
import { findGaps } from "@/ai/coverage";
import { startCoverage } from "@/data/nodes";
import { getUser } from "@/lib/auth";
import { fail, refuse, streamGeneration } from "@/lib/generation-stream";

export const maxDuration = 60;
const MAX_SUGGESTIONS = 8;

const same = (title: string) => title.trim().toLocaleLowerCase("pt-BR");

/** Só sugere. Quem grava é a ação de aceitar, um galho por vez. */
export async function POST(
  req: Request,
  ctx: RouteContext<"/api/maps/[id]/coverage">,
) {
  const user = await getUser();
  if (!user) return fail(401, "unauthorized");

  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return fail(400, "invalid_id");

  const start = await startCoverage(user, id.data);
  if (start.status !== "ok") return refuse(start);

  const result = findGaps(start.context, req.signal);
  const known = new Set(start.context.titles.map((t) => same(t.title)));
  let sent = 0;

  return streamGeneration({
    req,
    event: "coverage",
    id: id.data,
    result,
    async receive(send) {
      for await (const { title, summary } of result.elementStream) {
        const cut = title.slice(0, 80);
        // Passou do pedido ou já está no mapa: ignora.
        if (sent === MAX_SUGGESTIONS || known.has(same(cut))) continue;
        known.add(same(cut));
        sent++;
        send({
          type: "suggestion",
          suggestion: {
            id: crypto.randomUUID(), // só para a tela
            title: cut,
            summary: summary.slice(0, 300),
          },
        });
      }
    },
    async save() {
      await result.output; // rejeita se o JSON veio quebrado
      return true; // lista vazia também vale: não falta nada
    },
  });
}
