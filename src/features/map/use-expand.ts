"use client";

import { useEffect, useRef, useState } from "react";
import type { Quota } from "@/data/nodes";
import type { Branch } from "./branch-node";
import { latestBranches, rememberBranches } from "./map-memory";
import { type GenerationState, readLines, readQuota } from "./read-lines";

type StreamEvent =
  | { type: "node"; node: Branch }
  | { type: "done" | "refused" | "error" };

export function useExpand(initial: Branch[], copy: string) {
  const [saved, setSaved] = useState(() => latestBranches(copy, initial));
  useEffect(() => {
    if (saved !== initial) rememberBranches(copy, saved);
  }, [copy, initial, saved]);
  const [draft, setDraft] = useState<Branch[]>([]);
  const [state, setState] = useState<GenerationState>("idle");
  const [quota, setQuota] = useState<Quota | null>(null);
  const running = useRef<AbortController>(null);

  async function expand(id: string) {
    running.current?.abort();
    const current = new AbortController();
    running.current = current;
    setDraft([]);
    setState("loading");
    try {
      const res = await fetch(`/api/nodes/${id}/expand`, {
        method: "POST",
        signal: current.signal,
      });
      if (res.status === 429) {
        setQuota(await readQuota(res));
        return setState("quota");
      }
      if (res.status === 409) return setState("limit");
      if (!res.ok || !res.body) return setState("error");

      const received: Branch[] = [];
      for await (const event of readLines<StreamEvent>(res.body)) {
        if (event.type === "node") {
          received.push(event.node);
          setDraft([...received]);
        }
        if (event.type === "done") {
          // Os dois juntos: o finally só roda depois que o leitor fecha, e até lá
          // cada galho apareceria em dobro.
          setSaved((old) => [...old, ...received]);
          setDraft([]);
          return setState("idle");
        }
        if (event.type === "refused") return setState("refused");
      }
      setState("error"); // acabou sem "done": nada foi gravado
    } catch {
      if (running.current === current)
        setState(current.signal.aborted ? "idle" : "error");
    } finally {
      if (running.current === current) setDraft([]);
    }
  }

  /** Galho gravado por fora da geração: sugestão aceita. */
  const add = (branch: Branch) => setSaved((old) => [...old, branch]);
  /** O estudo mudou no servidor: status e data de revisão. */
  const update = (id: string, change: Partial<Branch>) =>
    setSaved((old) => old.map((b) => (b.id === id ? { ...b, ...change } : b)));

  return {
    add,
    update,
    saved,
    draft,
    state,
    quota,
    expand,
    stop: () => running.current?.abort(),
    reset: () => setState("idle"),
  };
}
