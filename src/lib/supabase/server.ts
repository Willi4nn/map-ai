import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/env";
import { cookieOptions } from "./cookies";

/** Cliente sem cookie: confere uma credencial sem mexer na sessão da pessoa. */
export const createStatelessClient = () =>
  createServerClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookies: { getAll: () => [], setAll: () => {} },
  });

// Crie um cliente por requisição: nunca guarde em variável global.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(items) {
        try {
          for (const { name, value, options } of items)
            cookieStore.set(name, value, options);
        } catch {
          // Server Component não grava cookie; o proxy.ts já renova a sessão.
        }
      },
    },
  });
}
