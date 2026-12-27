"use client";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

/** Tela de erro do Next. O motivo fica no log do servidor, não na tela. */
export default function LoadError({ retry }: { retry: () => void }) {
  return (
    <Empty role="alert" className="flex-1">
      <EmptyHeader>
        <EmptyTitle>Não consegui abrir esta página</EmptyTitle>
        <EmptyDescription>
          O que você já tinha continua salvo. Confira a conexão e tente de novo.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" onClick={() => retry()}>
          Tentar de novo
        </Button>
      </EmptyContent>
    </Empty>
  );
}
