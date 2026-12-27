import type { BranchStatus } from "./branch";
import { dayNumber, midnightIn } from "./calendar";

/** Dias até a próxima revisão. São um ponto de partida: ajuste com o uso. */
export const INTERVALS = [1, 3, 7, 14, 30];
export const PASSING = 4;

export type Study = {
  status: BranchStatus;
  /** Quantos intervalos já foram agendados em seguida. 0 é "nunca revisou". */
  reviewStep: number;
  reviewAt: Date | null;
};

/** Diz, questão por questão, se a opção escolhida é a certa. */
export const grade = (
  quiz: { options: string[]; answer: number }[],
  chosen: string[],
) => quiz.map((item, i) => item.options[item.answer] === chosen[i]);

/** O que muda no galho depois de um quiz com `correct` acertos. */
export function afterQuiz(
  { reviewStep, reviewAt }: Pick<Study, "reviewStep" | "reviewAt">,
  correct: number,
  now: Date,
): Study {
  // Errou: recomeça em 1 dia. A próxima, se acertar, já é a de 3.
  if (correct < PASSING)
    return {
      status: "learning",
      reviewStep: 1,
      reviewAt: midnightIn(now, INTERVALS[0]),
    };

  // Repetir o quiz antes da hora não pula intervalo.
  if (reviewAt && reviewAt > now)
    return { status: "mastered", reviewStep, reviewAt };

  const step = Math.min(reviewStep, INTERVALS.length - 1);
  return {
    status: "mastered",
    reviewStep: step + 1,
    reviewAt: midnightIn(now, INTERVALS[step]),
  };
}

export function reviewText(reviewAt: Date, now: Date) {
  if (reviewAt <= now) return "Hora de revisar";
  const days = dayNumber(reviewAt) - dayNumber(now);
  return days <= 1 ? "Revisão amanhã" : `Revisão em ${days} dias`;
}

export function overdueText(reviewAt: Date, now: Date) {
  const days = dayNumber(now) - dayNumber(reviewAt);
  if (days <= 0) return "vence hoje";
  return days === 1 ? "venceu ontem" : `venceu há ${days} dias`;
}
