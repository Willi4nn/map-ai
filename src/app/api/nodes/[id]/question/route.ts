import { z } from "zod";
import { answerQuestion } from "@/ai/question";
import { saveAnswer, startQuestion } from "@/data/nodes";
import { getUser } from "@/lib/auth";
import { fail, refuse, streamGeneration } from "@/lib/generation-stream";

export const maxDuration = 60;

const Body = z.object({ question: z.string().trim().min(2).max(500) });

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/nodes/[id]/question">,
) {
  const user = await getUser();
  if (!user) return fail(401, "unauthorized");

  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return fail(400, "invalid_id");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(400, "invalid_question");

  const askedAt = new Date();
  const start = await startQuestion(user, id.data);
  if (start.status !== "ok") return refuse(start);

  const { question } = body.data;
  const result = answerQuestion({ ...start.context, question }, req.signal);
  let answer = "";

  return streamGeneration({
    req,
    event: "question",
    id: id.data,
    result,
    async receive(send) {
      for await (const text of result.textStream) {
        answer += text;
        send({ type: "text", text });
      }
    },
    async save() {
      if (!answer.trim()) return false;
      await saveAnswer(user, id.data, { content: question, askedAt }, answer);
      return true;
    },
  });
}
