import { z } from "zod";
import { expandBranch } from "@/ai/expand";
import { type NewNode, saveBranches, startExpansion } from "@/data/nodes";
import { getUser } from "@/lib/auth";
import { fail, refuse, streamGeneration } from "@/lib/generation-stream";

export const maxDuration = 60;
const MAX_BRANCHES = 7;

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/nodes/[id]/expand">,
) {
  const user = await getUser();
  if (!user) return fail(401, "unauthorized");

  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return fail(400, "invalid_id");

  const start = await startExpansion(user, id.data);
  if (start.status !== "ok") return refuse(start);

  const { node, room, context } = start;
  const max = Math.min(MAX_BRANCHES, room);
  const result = expandBranch(context, req.signal);
  const rows: NewNode[] = [];

  return streamGeneration({
    req,
    event: "expand",
    id: node.id,
    result,
    async receive(send) {
      // Enquanto chega, o galho é provisório: o cliente mostra tracejado.
      for await (const { title, summary } of result.elementStream) {
        if (rows.length === max) continue; // passou do pedido: ignora o excesso
        const branch = {
          id: crypto.randomUUID(),
          parentId: node.id,
          title: title.slice(0, 80),
          summary: summary.slice(0, 300),
          position: context.children.length + rows.length,
          status: "new" as const,
        };
        rows.push({ ...branch, mapId: node.mapId, depth: node.depth + 1 });
        send({ type: "node", node: branch });
      }
    },
    async save() {
      await result.output; // rejeita se o JSON veio quebrado
      if (rows.length === 0) return false;
      return saveBranches(user, node.mapId, rows);
    },
  });
}
