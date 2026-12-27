import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db/client";

export const AI_QUOTAS = [
  { scope: "minute", bucket: "ai:minuto", max: 10, window: "1 minute" },
  { scope: "day", bucket: "ai:dia", max: 200, window: "1 day" },
] as const;
/** Criar mapa não chama a IA, mas ocupa o banco. */
export const MAP_QUOTAS = [
  { scope: "day", bucket: "mapa:dia", max: 100, window: "1 day" },
] as const;

export type Quota = {
  scope: "minute" | "day";
  limit: number;
  resetsAt: string;
};

/** Desconta um uso de cada janela. Devolve a janela que acabou, ou null. */
export async function consumeQuota(
  tx: Tx,
  quotas: typeof AI_QUOTAS | typeof MAP_QUOTAS,
): Promise<Quota | null> {
  for (const { scope, bucket, max, window } of quotas) {
    const { rows } = await tx.execute<{ ok: boolean; resets: number }>(sql`
      select private.consume_quota(${bucket}, ${max}::integer, ${window}::interval) as ok,
             extract(epoch from ${window}::interval + date_bin(${window}::interval, now(),
               timestamptz '2000-01-01 00:00:00+00'))::integer as resets`);
    const row = rows[0];
    if (!row?.ok) {
      const resetsAt = new Date((row?.resets ?? 0) * 1000).toISOString();
      return { scope, limit: max, resetsAt };
    }
  }
  return null;
}
