"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Branch } from "@/lib/branch";
import { latestBranches, rememberBranches } from "./map-memory";
import { useStream } from "./use-stream";

type StreamEvent = { type: "node"; node: Branch };

export function useExpand(initial: Branch[], copy: string) {
  const { run, ...stream } = useStream();
  const [saved, setSaved] = useState(() => latestBranches(copy, initial));
  useEffect(() => {
    if (saved !== initial) rememberBranches(copy, saved);
  }, [copy, initial, saved]);
  const [draft, setDraft] = useState<Branch[]>([]);

  // Saiu do mapa: cancela. Sem isso o servidor gravaria galhos que a cópia
  // guardada da página não tem. A espera é pelo Strict Mode, que desmonta e
  // monta de novo na hora.
  const mounted = useRef(false);
  const stop = useEffectEvent(() => stream.stop());
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      setTimeout(() => {
        if (!mounted.current) stop();
      });
    };
  }, []);

  async function expand(id: string) {
    const received: Branch[] = [];
    setDraft([]);
    const isCurrent = await run<StreamEvent>(
      `/api/nodes/${id}/expand`,
      null,
      ({ node }) => {
        received.push(node);
        setDraft([...received]);
      },
      () => {
        // Os dois juntos, para nenhum galho aparecer em dobro.
        setSaved((old) => [...old, ...received]);
        setDraft([]);
      },
    );
    if (isCurrent) setDraft([]);
  }

  /** Galho gravado por fora da geração: sugestão aceita. */
  const add = (branch: Branch) => setSaved((old) => [...old, branch]);
  /** O estudo mudou no servidor: status e data de revisão. */
  const update = (id: string, change: Partial<Branch>) =>
    setSaved((old) => old.map((b) => (b.id === id ? { ...b, ...change } : b)));

  return { ...stream, add, update, saved, draft, expand };
}
