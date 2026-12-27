import { describe, expect, it } from "vitest";
import {
  afterQuiz,
  grade,
  overdueText,
  reviewText,
  type Study,
} from "./review";

const now = new Date("2026-12-27T18:00:00Z"); // 15h em São Paulo
const fresh = { reviewStep: 0, reviewAt: null };

/** Dias de calendário, em São Paulo, entre `from` e a revisão. */
const days = ({ reviewAt }: Study, from: Date) =>
  Math.ceil(((reviewAt?.getTime() ?? 0) - from.getTime()) / 86_400_000);

describe("grade", () => {
  it("compara a opção escolhida com o gabarito", () => {
    const quiz = [
      { options: ["a", "b"], answer: 1 },
      { options: ["c", "d"], answer: 0 },
      { options: ["e", "f"], answer: 0 },
    ];
    expect(grade(quiz, ["b", "d"])).toEqual([true, false, false]);
  });
});

describe("afterQuiz", () => {
  it.each([
    [0, "learning"],
    [3, "learning"],
    [4, "mastered"],
    [5, "mastered"],
  ])("%i acertos deixa o galho %s", (correct, status) => {
    const next = afterQuiz(fresh, correct, now);
    expect(next.status).toBe(status);
    expect(days(next, now)).toBe(1);
  });

  it("espera 1, 3, 7, 14 e 30 dias, e depois fica em 30", () => {
    let study: Study = { status: "new", ...fresh };
    let today = now;
    const waited: number[] = [];
    for (let i = 0; i < 7; i++) {
      study = afterQuiz(study, 5, today);
      waited.push(days(study, today));
      today = new Date((study.reviewAt?.getTime() ?? 0) + 3_600_000);
    }
    expect(waited).toEqual([1, 3, 7, 14, 30, 30, 30]);
  });

  it("quem erra recomeça em 1 e depois vai para 3", () => {
    const failed = afterQuiz({ reviewStep: 4, reviewAt: now }, 2, now);
    expect(days(failed, now)).toBe(1);
    const later = new Date("2026-12-28T18:00:00Z");
    expect(days(afterQuiz(failed, 5, later), later)).toBe(3);
  });

  it("acertar de novo antes da hora não pula intervalo", () => {
    const first = afterQuiz(fresh, 5, now);
    expect(afterQuiz(first, 5, now)).toEqual(first);
  });

  it("errar e acertar no mesmo dia domina, mas a revisão continua amanhã", () => {
    const failed = afterQuiz(fresh, 1, now);
    const passed = afterQuiz(failed, 4, now);
    expect(passed).toEqual({ ...failed, status: "mastered" });
  });

  it("vence à meia-noite de São Paulo, não 24 horas depois", () => {
    const lateNight = new Date("2026-12-28T02:30:00Z"); // 27/12, 23h30
    expect(afterQuiz(fresh, 5, lateNight).reviewAt).toEqual(
      new Date("2026-12-28T03:00:00Z"),
    );
  });
});

describe("textos", () => {
  it("diz quando é a revisão", () => {
    const at = (iso: string) => reviewText(new Date(iso), now);
    expect(at("2026-12-27T03:00:00Z")).toBe("Hora de revisar");
    expect(at("2026-12-28T03:00:00Z")).toBe("Revisão amanhã");
    expect(at("2026-12-30T03:00:00Z")).toBe("Revisão em 3 dias");
  });

  it("diz há quanto tempo venceu", () => {
    const at = (iso: string) => overdueText(new Date(iso), now);
    expect(at("2026-12-27T03:00:00Z")).toBe("vence hoje");
    expect(at("2026-12-26T03:00:00Z")).toBe("venceu ontem");
    expect(at("2026-12-20T03:00:00Z")).toBe("venceu há 7 dias");
  });
});
