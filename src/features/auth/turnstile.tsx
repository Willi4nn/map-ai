"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useEffect, useRef, useState } from "react";

/** Preenche o campo escondido `cf-turnstile-response`. Cada código vale um envio. */
export function Captcha({
  siteKey,
  result,
}: {
  siteKey: string;
  /** Resposta do último envio: quando muda, pede um código novo. */
  result: unknown;
}) {
  const widget = useRef<TurnstileInstance>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (result) widget.current?.reset();
  }, [result]);

  return (
    <div>
      <Turnstile
        ref={widget}
        siteKey={siteKey}
        options={{ size: "flexible", language: "pt-br" }}
        onError={() => setFailed(true)}
        onSuccess={() => setFailed(false)}
      />
      {failed ? (
        <p role="alert" className="pt-2 text-destructive text-sm">
          A verificação de segurança não carregou. Confira a conexão e
          recarregue a página.
        </p>
      ) : null}
    </div>
  );
}
