import { randomInt } from "node:crypto";
import { z } from "zod";
import { createQuiz } from "@/ai/quiz";
import { type QuizItem, saveQuiz, startQuiz } from "@/data/nodes";
import { getUser } from "@/lib/auth";
import { fail, refuse, streamGeneration } from "@/lib/generation-stream";

export const maxDuration = 60;
const QUESTIONS = 5;
const MAX_OPTIONS = 4;

/** Põe a certa em um lugar sorteado. Devolve null se sobrou uma opção só. */
function toItem(
  question: string,
  correct: string,
  wrong: string[],
): QuizItem | null {
  const cut = (text: string) => text.slice(0, 200);
  const options = [...new Set(wrong.map(cut))]
    .filter((option) => option !== cut(correct))
    .slice(0, MAX_OPTIONS - 1);
  if (options.length === 0) return null;
  const answer = randomInt(options.length + 1);
  options.splice(answer, 0, cut(correct));
  return { question: question.slice(0, 300), options, answer };
}

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/nodes/[id]/quiz">,
) {
  const user = await getUser();
  if (!user) return fail(401, "unauthorized");

  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return fail(400, "invalid_id");

  const start = await startQuiz(user, id.data);
  if (start.status !== "ok") return refuse(start);

  const result = createQuiz(start.context, req.signal);
  const items: QuizItem[] = [];

  return streamGeneration({
    req,
    event: "quiz",
    id: id.data,
    result,
    async receive(send) {
      for await (const { question, correct, wrong } of result.elementStream) {
        if (items.length === QUESTIONS) continue; // passou do pedido: ignora o excesso
        const item = toItem(question, correct, wrong);
        if (!item) continue;
        items.push(item);
        // O gabarito fica aqui: a tela recebe só a pergunta e as opções.
        const { answer: _, ...visible } = item;
        send({ type: "question", question: visible });
      }
    },
    async save() {
      await result.output; // rejeita se o JSON veio quebrado
      if (items.length !== QUESTIONS) return false;
      await saveQuiz(user, id.data, items);
      return true;
    },
  });
}
