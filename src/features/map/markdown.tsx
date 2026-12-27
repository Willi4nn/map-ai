"use client";

import { Streamdown } from "streamdown/core";

const TRANSLATIONS = {
  close: "Fechar",
  copied: "Copiado",
  copyLink: "Copiar link",
  externalLinkWarning: "Este link leva para fora do MapAI.",
  openExternalLink: "Abrir link externo?",
  openLink: "Abrir link",
};

/** Texto da IA. A versão core não monta HTML, e imagem fica de fora. */
export function Markdown({
  children,
  streaming = false,
}: {
  children: string;
  streaming?: boolean;
}) {
  return (
    <Streamdown
      mode={streaming ? "streaming" : "static"}
      disallowedElements={["img"]}
      controls={false}
      translations={TRANSLATIONS}
      className="break-words text-base leading-7"
    >
      {children}
    </Streamdown>
  );
}
