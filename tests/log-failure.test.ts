import { APICallError, RetryError } from "ai";
import { beforeEach, expect, it, vi } from "vitest";
import { logFailure } from "@/ai/log-failure";

const failure = (statusCode: number | undefined, message: string) =>
  new APICallError({
    message,
    statusCode,
    url: "https://generativelanguage.googleapis.com",
    requestBodyValues: { prompt: "TEMA DA PESSOA" },
    responseBody: JSON.stringify({ error: { message } }),
  });

beforeEach(() => {
  vi.spyOn(console, "error").mockReset();
});

it.each([
  [400, "API key not valid. Please pass a valid API key.", "chave inválida"],
  [429, "You exceeded your current quota", "limite de uso"],
  [404, "model: x", "modelo não encontrado"],
  [400, "TEMA DA PESSOA é inválido", "pedido recusado"],
  [undefined, "fetch failed", "sem resposta"],
])("%s %s: diz o motivo sem o texto da pessoa", (status, message, reason) => {
  logFailure({ error: failure(status, message) });
  const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
  expect(logged).toContain(reason);
  expect(logged).not.toContain("TEMA");
});

it("acha o motivo depois das novas tentativas", () => {
  const last = failure(503, "overloaded");
  logFailure({
    error: new RetryError({
      message: "x",
      reason: "maxRetriesExceeded",
      errors: [last],
    }),
  });
  expect(console.error).toHaveBeenCalledWith(
    "ai.call",
    503,
    "API do Google sobrecarregada",
  );
});
