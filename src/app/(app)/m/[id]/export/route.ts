import { z } from "zod";
import { getExport } from "@/data/maps";
import { getUser } from "@/lib/auth";
import { exportMap } from "@/lib/export-map";

/** Baixa o mapa inteiro em Markdown. */
export async function GET(_: Request, ctx: RouteContext<"/m/[id]/export">) {
  const user = await getUser();
  if (!user) return new Response("Entre para baixar o mapa.", { status: 401 });

  const id = z.uuid().safeParse((await ctx.params).id);
  const map = id.success ? await getExport(user, id.data) : null;
  if (!map) return new Response("Mapa não encontrado.", { status: 404 });

  const name = `${map.title.replace(/[^\p{L}\p{N} -]/gu, "").trim() || "mapa"}.md`;
  return new Response(exportMap(map.nodes, map.lessons), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="mapa.md"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
    },
  });
}
