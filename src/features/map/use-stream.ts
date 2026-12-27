"use client";

import { useRef, useState } from "react";
import type { Quota } from "@/data/nodes";
import { type GenerationState, readLines, readQuota } from "./read-lines";

type End = { type: "done" | "refused" | "error" };

/** Uma geração por vez: pede, lê linha a linha e diz como terminou. */
export function useStream() {
  const [state, setState] = useState<GenerationState>("idle");
  const [quota, setQuota] = useState<Quota | null>(null);
  const running = useRef<AbortController>(null);

  /** `onDone` só roda com tudo gravado. Devolve false se outra geração tomou o lugar. */
  async function run<Event extends { type: string }>(
    url: string,
    body: object | null,
    onEvent: (event: Event) => void,
    onDone: () => Promise<void> | void,
  ): Promise<boolean> {
    running.current?.abort();
    const current = new AbortController();
    running.current = current;
    const finish = (next: GenerationState) => {
      if (running.current !== current) return false;
      setState(next);
      return true;
    };
    setState("loading");
    try {
      const res = await fetch(url, {
        method: "POST",
        signal: current.signal,
        ...(body && {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      });
      if (res.status === 429) {
        setQuota(await readQuota(res));
        return finish("quota");
      }
      if (res.status === 409) return finish("limit");
      if (!res.ok || !res.body) return finish("error");

      let end: End["type"] = "error"; // acabou sem "done": nada foi gravado
      for await (const event of readLines<Event | End>(res.body)) {
        if (["done", "refused", "error"].includes(event.type))
          end = (event as End).type;
        else onEvent(event as Event);
      }
      if (end === "done" && running.current === current) await onDone();
      return finish(end === "done" ? "idle" : end);
    } catch {
      return finish(current.signal.aborted ? "idle" : "error");
    }
  }

  return {
    state,
    quota,
    run,
    stop: () => running.current?.abort(),
    reset: () => setState("idle"),
  };
}
