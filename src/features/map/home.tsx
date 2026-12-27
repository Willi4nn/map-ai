"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { Quota } from "@/data/quota";
import { startMap } from "./actions";
import { Composer } from "./composer";
import { type DueItem, DueList } from "./due-list";
import { takeHomeIsOld } from "./map-memory";
import { type Status, StatusNotice, useOnline } from "./status";

const EXAMPLE_TOPICS = [
  "Fotossíntese",
  "Revolução Francesa",
  "Juros compostos",
  "Como funciona a internet",
];

export function Home({
  forced,
  due,
}: {
  forced: Status | null;
  due: DueItem[];
}) {
  const [creating, startCreating] = useTransition();
  const [failed, setFailed] = useState<string | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const online = useOnline();
  const router = useRouter();
  // Voltou de um mapa: as revisões vencidas podem ter mudado.
  useEffect(() => {
    if (takeHomeIsOld()) router.refresh();
  }, [router]);

  const create = (topic: string) =>
    startCreating(async () => {
      setFailed(null);
      try {
        const result = await startMap(topic);
        if (result === false) setFailed(topic);
        else setQuota(result);
      } catch (error) {
        // O redirecionamento do Next também chega como erro: deixa passar.
        if (error instanceof Error && "digest" in error) throw error;
        setFailed(topic);
      }
    });

  const status: Status =
    forced ?? (!online ? "offline" : quota ? "quota" : "idle");
  const generating = creating || status === "generating";
  const blocked = status === "offline" || status === "quota";

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="flex min-h-full flex-col items-center justify-center gap-6 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <h1 className="text-balance text-center font-semibold text-2xl md:text-3xl">
          O que você quer aprender?
        </h1>
        <Composer
          label="Tema do mapa"
          placeholder="Digite um tema…"
          onSubmit={create}
          generating={generating}
          disabled={blocked}
        />
        <ul
          aria-label="Temas de exemplo"
          className="flex max-w-3xl flex-wrap justify-center gap-2"
        >
          {EXAMPLE_TOPICS.map((topic) => (
            <li key={topic}>
              <Button
                variant="outline"
                size="lg"
                className="rounded-full"
                disabled={generating || blocked}
                onClick={() => create(topic)}
              >
                {topic}
              </Button>
            </li>
          ))}
        </ul>
        <div className="w-full max-w-3xl">
          <output className="block text-center text-muted-foreground text-sm">
            {generating ? "Montando seu mapa…" : null}
          </output>
          {failed && status === "idle" && !creating ? (
            <StatusNotice
              status="error"
              what="map"
              onRetry={() => create(failed)}
            />
          ) : (
            <StatusNotice
              status={status}
              what="map"
              quota={quota}
              onRetry={() => {}}
            />
          )}
        </div>
        <DueList items={due} />
      </div>
    </div>
  );
}
