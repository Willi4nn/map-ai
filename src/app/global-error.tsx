"use client";

// Troca o layout raiz, então não tem o CSS do app. O estilo vai em style="",
// porque a CSP bloqueia <style> sem nonce.
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="pt-BR" style={{ colorScheme: "light dark" }}>
      <body style={{ fontFamily: "system-ui", padding: 24 }}>
        <title>Erro · MapAI</title>
        <h1>O MapAI não abriu</h1>
        <p>O que você já tinha continua salvo.</p>
        <button type="button" onClick={() => retry()}>
          Tentar de novo
        </button>
      </body>
    </html>
  );
}
