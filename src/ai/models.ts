import "server-only";
import { type GoogleLanguageModelOptions, google } from "@ai-sdk/google";
import { logFailure } from "./log-failure";
import { withBackup } from "./with-backup";

// Trocar de provedor ou de modelo é mexer só aqui (e na chave, em src/env.ts).
const light = google("gemini-3.5-flash-lite");
const main = withBackup(google("gemini-3.8-flash"), light);

export const models = {
  branches: main,
  lesson: main,
  question: main,
  coverage: main,
  quiz: light,
};

/** Pensa pouco antes de responder: mais rápido e mais barato. */
const providerOptions = {
  google: {
    thinkingConfig: { thinkingLevel: "low" },
  } satisfies GoogleLanguageModelOptions,
};

/** Ninguém espera para sempre: passou disso, a tela mostra o erro. */
const timeout = { totalMs: 55_000, chunkMs: 20_000 };

/** O que toda chamada usa igual. */
export const defaults = {
  providerOptions,
  timeout,
  maxOutputTokens: 8000, // o raciocínio também conta aqui
  onError: logFailure, // quem consome o stream trata; aqui só registra o motivo
};
