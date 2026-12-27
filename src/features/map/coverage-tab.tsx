"use client";

import { CheckIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type { Coverage } from "./use-coverage";

/** As sugestões do que falta. Cada uma espera um sim ou um não. */
export function Suggestions({ coverage }: { coverage: Coverage }) {
  const { suggestions, accepting, problem, accept, dismiss, state } = coverage;
  const busy = accepting !== null || state === "loading";

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        Nada entra no mapa sem você adicionar.
      </p>
      {problem ? (
        <p role="alert" className="text-destructive text-sm">
          {problem}
        </p>
      ) : null}
      <ul aria-label="Sugestões" className="flex flex-col gap-3">
        {suggestions.map((suggestion) => (
          <li
            key={suggestion.id}
            className="flex flex-col gap-3 rounded-xl border border-dashed p-3"
          >
            <div className="min-w-0 break-words">
              <p className="font-medium">{suggestion.title}</p>
              <p className="text-muted-foreground text-sm">
                {suggestion.summary}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={busy}
                aria-label={`Adicionar ${suggestion.title}`}
                onClick={() => accept(suggestion)}
              >
                <CheckIcon data-icon="inline-start" aria-hidden />
                Adicionar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                aria-label={`Recusar ${suggestion.title}`}
                onClick={() => dismiss(suggestion.id)}
              >
                <XIcon data-icon="inline-start" aria-hidden />
                Recusar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
