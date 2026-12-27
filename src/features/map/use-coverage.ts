"use client";

import { useState } from "react";
import { acceptSuggestion } from "./actions";
import type { Branch } from "./branch-node";
import { useStream } from "./use-stream";

export type Suggestion = { id: string; title: string; summary: string };
type StreamEvent = { type: "suggestion"; suggestion: Suggestion };

/** Sugestões do que falta no mapa. Só entram uma a uma, quando a pessoa aceita. */
export function useCoverage(mapId: string, onAccept: (branch: Branch) => void) {
  const { run, ...stream } = useStream();
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [checked, setChecked] = useState(false);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const dismiss = (id: string) =>
    setSuggestions((old) => old.filter((s) => s.id !== id));

  async function check() {
    setSuggestions([]);
    setChecked(false);
    setProblem(null);
    let complete = false;
    const isCurrent = await run<StreamEvent>(
      `/api/maps/${mapId}/coverage`,
      null,
      ({ suggestion }) => setSuggestions((old) => [...old, suggestion]),
      () => {
        complete = true;
        setChecked(true);
      },
    );
    if (isCurrent && !complete) setSuggestions([]);
  }

  async function accept({ id, title, summary }: Suggestion) {
    setAccepting(id);
    setProblem(null);
    let branch: Awaited<ReturnType<typeof acceptSuggestion>> = null;
    try {
      branch = await acceptSuggestion(mapId, { title, summary });
    } catch {
      // Sem conexão: cai na mensagem de baixo.
    }
    setAccepting(null);
    if (branch === "limit")
      return setProblem("Não coube: o mapa já tem 300 galhos.");
    if (!branch)
      return setProblem("Não consegui adicionar o galho. Tente de novo.");
    dismiss(id);
    onAccept(branch);
  }

  return {
    ...stream,
    suggestions,
    checked,
    accepting,
    problem,
    check,
    accept,
    dismiss,
  };
}
export type Coverage = ReturnType<typeof useCoverage>;
