"use client";

import { useState } from "react";
import type { Content, QuizQuestion } from "@/data/nodes";
import { loadContent } from "./actions";
import { useStream } from "./use-stream";

export type ContentKind = "lesson" | "question" | "quiz";
export type ContentJob = { id: string; kind: ContentKind; question?: string };
export type ContentDraft = ContentJob & {
  text: string;
  questions: QuizQuestion[];
};

type StreamEvent =
  | { type: "text"; text: string }
  | { type: "question"; question: QuizQuestion };

/** Aula, perguntas e quiz: o que está salvo e o que está chegando agora. */
export function useContent(onSaved: (job: ContentJob) => void) {
  const { run, ...stream } = useStream();
  const [contents, setContents] = useState<Record<string, Content | "error">>(
    {},
  );
  const [draft, setDraft] = useState<ContentDraft | null>(null);

  async function read(id: string) {
    let content: Content | "error" = "error";
    try {
      content = (await loadContent(id)) ?? "error";
    } catch {
      // Sem conexão: o painel mostra o erro com "Tentar de novo".
    }
    return () => setContents((old) => ({ ...old, [id]: content }));
  }

  const load = async (id: string) => (await read(id))();

  async function generate(job: ContentJob) {
    let received: ContentDraft = { ...job, text: "", questions: [] };
    setDraft(received);
    const isCurrent = await run<StreamEvent>(
      `/api/nodes/${job.id}/${job.kind}`,
      job.question ? { question: job.question } : null,
      (event) => {
        received =
          event.type === "text"
            ? { ...received, text: received.text + event.text }
            : {
                ...received,
                questions: [...received.questions, event.question],
              };
        setDraft(received);
      },
      async () => {
        const show = await read(job.id);
        show(); // troca o provisório pelo que ficou gravado, de uma vez
        setDraft(null);
        onSaved(job);
      },
    );
    if (isCurrent) setDraft(null);
  }

  return { ...stream, contents, draft, load, generate };
}
