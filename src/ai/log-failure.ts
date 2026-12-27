import "server-only";
import { APICallError, RetryError } from "ai";

const BAD_KEY = "chave inválida: confira GOOGLE_GENERATIVE_AI_API_KEY";
const HINTS: Record<number, string> = {
  401: BAD_KEY,
  403: "chave sem permissão para a API do Gemini",
  404: "modelo não encontrado ou sem acesso",
  429: "limite de uso ou crédito do Google esgotado",
  503: "API do Google sobrecarregada",
};

/**
 * Por que a API recusou. Nunca registra a mensagem original nem o corpo do
 * pedido: eles podem trazer o texto da pessoa.
 */
export function logFailure({ error }: { error: unknown }) {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (!APICallError.isInstance(cause)) return; // a rota já registra o nome
  const status = cause.statusCode ?? 0;
  // O Google responde 400, e não 401, quando a chave está errada.
  const badKey = /api key not valid|API_KEY_INVALID|api key expired/i.test(
    `${cause.message} ${cause.responseBody ?? ""}`,
  );
  console.error(
    "ai.call",
    status,
    badKey
      ? BAD_KEY
      : (HINTS[status] ?? (status ? "pedido recusado" : "sem resposta da API")),
  );
}
