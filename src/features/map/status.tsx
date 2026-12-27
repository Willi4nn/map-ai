"use client";

import {
  HandPalmIcon,
  HourglassIcon,
  TreeStructureIcon,
  WarningCircleIcon,
  WifiSlashIcon,
} from "@phosphor-icons/react";
import { useSyncExternalStore } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { Quota } from "@/data/nodes";

export type Status =
  | "idle"
  | "generating"
  | "error"
  | "quota"
  | "limit"
  | "refused"
  | "offline";
export type What =
  | "map"
  | "expand"
  | "lesson"
  | "question"
  | "quiz"
  | "coverage";

const FAILED: Record<What, string> = {
  map: "Não consegui criar o mapa.",
  expand: "Não consegui gerar os galhos.",
  lesson: "Não consegui escrever a aula.",
  question: "Não consegui responder.",
  quiz: "Não consegui montar o quiz.",
  coverage: "Não consegui comparar o mapa.",
};

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

const hour = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});

const PERIOD = { minute: "deste minuto", day: "de hoje" };

export function StatusNotice({
  status,
  what,
  onRetry,
  quota = null,
}: {
  status: Status;
  what: What;
  onRetry?: () => void;
  quota?: Quota | null;
}) {
  if (status === "error")
    return (
      <Alert variant="destructive">
        <WarningCircleIcon aria-hidden />
        <AlertTitle>{FAILED[what]} Nada foi salvo.</AlertTitle>
        <AlertDescription>
          O que você já tinha continua como estava.
        </AlertDescription>
        {onRetry ? (
          <div className="col-start-2 pt-2">
            <Button variant="outline" size="sm" onClick={onRetry}>
              Tentar de novo
            </Button>
          </div>
        ) : null}
      </Alert>
    );
  if (status === "quota")
    return (
      <Alert role="status">
        <HourglassIcon aria-hidden />
        <AlertTitle>
          {quota
            ? `Você usou as ${quota.limit} gerações ${PERIOD[quota.scope]}.`
            : "Suas gerações acabaram por agora."}
        </AlertTitle>
        <AlertDescription>
          {quota
            ? `Dá para gerar de novo às ${hour.format(new Date(quota.resetsAt))}, no horário de Brasília. `
            : null}
          Até lá, dá para ler e rever seus mapas.
        </AlertDescription>
      </Alert>
    );
  if (status === "limit")
    return (
      <Alert role="status">
        <TreeStructureIcon aria-hidden />
        <AlertTitle>Não cabem mais subgalhos aqui.</AlertTitle>
        <AlertDescription>
          Um mapa vai até 300 galhos e 12 níveis. Para continuar o assunto, crie
          um mapa novo com este tema.
        </AlertDescription>
      </Alert>
    );
  if (status === "refused")
    return (
      <Alert role="status">
        <HandPalmIcon aria-hidden />
        <AlertTitle>A IA não quis falar sobre isto.</AlertTitle>
        <AlertDescription>
          Nada foi salvo. Tente outras palavras ou siga por outro galho.
        </AlertDescription>
      </Alert>
    );
  if (status === "offline")
    return (
      <Alert role="status">
        <WifiSlashIcon aria-hidden />
        <AlertTitle>Você está sem conexão.</AlertTitle>
        <AlertDescription>
          Dá para ler o que está aberto. As ações de IA voltam quando a internet
          voltar.
        </AlertDescription>
      </Alert>
    );
  return null;
}
