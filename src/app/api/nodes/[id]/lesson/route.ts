import { z } from "zod";
import { writeLesson } from "@/ai/lesson";
import { saveLesson, startLesson } from "@/data/nodes";
import { getUser } from "@/lib/auth";
import { fail, refuse, streamGeneration } from "@/lib/generation-stream";

export const maxDuration = 120;

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/nodes/[id]/lesson">,
) {
  const user = await getUser();
  if (!user) return fail(401, "unauthorized");

  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return fail(400, "invalid_id");

  const start = await startLesson(user, id.data);
  if (start.status !== "ok") return refuse(start);

  const result = writeLesson(start.context, req.signal);
  let markdown = "";

  return streamGeneration({
    req,
    event: "lesson",
    id: id.data,
    result,
    async receive(send) {
      for await (const text of result.textStream) {
        markdown += text;
        send({ type: "text", text });
      }
    },
    async save() {
      if (!markdown.trim()) return false;
      await saveLesson(user, id.data, markdown);
      return true;
    },
  });
}
