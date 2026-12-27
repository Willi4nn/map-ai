import type { Status } from "./status";

const FORCED = {
  gerando: "generating",
  erro: "error",
  cota: "quota",
  cheio: "limit",
  recusa: "refused",
  offline: "offline",
} as const;

/** `?estado=erro` mostra um estado à força. Só vale em desenvolvimento. */
export function forcedStatus(
  value: string | string[] | undefined,
): Status | null {
  if (process.env.NODE_ENV !== "development" || typeof value !== "string")
    return null;
  return FORCED[value as keyof typeof FORCED] ?? null;
}
