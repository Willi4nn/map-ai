import "server-only";
import { sql } from "drizzle-orm";
import { type Session, withUser } from "@/db/client";

/** Falso quando a conta tem autenticador e esta sessão ainda não passou por ele. */
export function isMfaSatisfied(user: Session): Promise<boolean> {
  return withUser(user, async (tx) => {
    const { rows } = await tx.execute<{ ok: boolean }>(
      sql`select private.mfa_satisfied() as ok`,
    );
    return rows[0]?.ok === true;
  });
}

/** Apaga a conta; mapas, galhos e contadores vão junto por cascata. */
export async function deleteOwnAccount(user: Session): Promise<void> {
  await withUser(user, (tx) =>
    tx.execute(sql`select private.delete_own_account()`),
  );
}
