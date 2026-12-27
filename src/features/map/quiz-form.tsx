"use client";

import { CheckCircleIcon, XCircleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { QuizQuestion, QuizResult } from "@/data/nodes";
import { reviewText } from "@/lib/review";
import { submitQuiz } from "./actions";

type Props = {
  nodeId: string;
  quiz: QuizQuestion[];
  /** Ainda chegando: dá para ler, mas não para enviar. */
  writing: boolean;
  disabled: boolean;
  onGraded: (study: QuizResult["study"]) => void;
  onStale: () => void;
  onNewQuiz: () => void;
};

const PROBLEM = "Não consegui corrigir. Suas respostas continuam aqui.";

export function QuizForm({
  nodeId,
  quiz,
  writing,
  disabled,
  onGraded,
  onStale,
  onNewQuiz,
}: Props) {
  const [attempt, setAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const [graded, setGraded] = useState<QuizResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function send(form: HTMLFormElement) {
    const data = new FormData(form);
    setSending(true);
    setProblem(null);
    try {
      const result = await submitQuiz(
        nodeId,
        quiz.map((_, i) => String(data.get(`q${i}`))),
      );
      if (result === "stale") {
        setProblem("Este quiz mudou em outra aba. Carreguei o novo.");
        onStale();
      } else if (result) {
        setGraded(result);
        onGraded(result.study);
      } else setProblem(PROBLEM);
    } catch {
      setProblem(PROBLEM);
    }
    setSending(false);
  }

  const restart = () => {
    setGraded(null);
    setProblem(null);
    setAttempt((n) => n + 1);
  };

  const right = graded?.results.filter(Boolean).length ?? 0;

  return (
    <form
      key={attempt}
      className="flex flex-col gap-8 text-base"
      onSubmit={(event) => {
        event.preventDefault();
        if (!sending && !writing) send(event.currentTarget);
      }}
    >
      <ol className="flex flex-col gap-8">
        {quiz.map(({ question, options }, index) => {
          const result = graded?.results[index];
          return (
            <li key={question}>
              <fieldset
                disabled={graded !== null || sending}
                className="flex min-w-0 flex-col gap-3"
              >
                <legend className="mb-3 break-words font-medium">
                  {index + 1}. {question}
                </legend>
                {options.map((option) => (
                  <label
                    key={option}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border p-3 hover:bg-muted has-disabled:cursor-default has-checked:border-primary has-focus-visible:ring-2 has-focus-visible:ring-ring"
                  >
                    <input
                      type="radio"
                      name={`q${index}`}
                      value={option}
                      required
                      className="size-4 shrink-0 accent-primary outline-none"
                    />
                    <span className="min-w-0 break-words">{option}</span>
                  </label>
                ))}
              </fieldset>
              {result === undefined ? null : (
                <p className="flex items-center gap-2 pt-3 font-medium text-sm">
                  {result ? (
                    <CheckCircleIcon weight="fill" aria-hidden />
                  ) : (
                    <XCircleIcon className="text-destructive" aria-hidden />
                  )}
                  {result ? "Você acertou" : "Não é esta. Reveja na aula"}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-col gap-3">
        <output className="block">
          {graded ? (
            <>
              <strong className="block">
                Você acertou {right} de {quiz.length}.{" "}
                {graded.study.status === "mastered"
                  ? "Galho dominado!"
                  : "Reveja a aula: com 4 acertos, o galho fica dominado."}
              </strong>
              {graded.study.reviewAt ? (
                <span className="text-muted-foreground text-sm">
                  {reviewText(graded.study.reviewAt, new Date())}.
                </span>
              ) : null}
            </>
          ) : null}
        </output>
        {problem ? (
          <p role="alert" className="text-destructive text-sm">
            {problem}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {graded ? (
            <>
              <Button type="button" variant="outline" onClick={restart}>
                Refazer
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={disabled}
                onClick={() => {
                  restart(); // a correção antiga não vale para o quiz novo
                  onNewQuiz();
                }}
              >
                Gerar outro quiz
              </Button>
            </>
          ) : (
            <Button type="submit" disabled={sending || writing}>
              {sending ? <Spinner data-icon="inline-start" /> : null}
              Corrigir
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
