import "server-only";
import { z } from "zod";

// Formato do que fica em node_contents.body, conferido a cada leitura.
export const LessonBody = z.object({ markdown: z.string() });

const Question = z.object({
  question: z.string(),
  options: z.array(z.string()),
});
/** Para a tela. O z.object descarta o que não está aqui: é o que segura o gabarito. */
export const PublicQuiz = z.object({ questions: z.array(Question) });
/** Com o gabarito. Só para corrigir, no servidor. */
export const AnswerKey = z.object({
  questions: z.array(Question.extend({ answer: z.number().int().min(0) })),
});
