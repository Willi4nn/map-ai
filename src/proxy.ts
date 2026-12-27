import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { cookieOptions } from "@/lib/supabase/cookies";

const PUBLIC = [
  "/login",
  "/signup",
  "/verify",
  "/forgot-password",
  "/auth/callback",
];
const isDev = process.env.NODE_ENV === "development";

const buildCsp = (nonce: string) =>
  [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "style-src-attr 'unsafe-inline'", // shadcn e React Flow usam style="" no HTML
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src https://challenges.cloudflare.com", // Turnstile
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  // API só atende chamada feita pelo próprio site.
  if (isApi && request.headers.get("sec-fetch-site") !== "same-origin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);
  request.headers.set("x-nonce", nonce);
  request.headers.set("Content-Security-Policy", csp);
  // Para o requireUser() saber aonde voltar. Baixar arquivo volta para o mapa.
  const path = pathname.replace(/\/export$/, "") + search;
  request.headers.set("x-path", path);
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.SUPABASE_URL ?? "",
    process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
    {
      cookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(items, cacheHeaders) {
          for (const { name, value } of items) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of items)
            response.cookies.set(name, value, options);
          for (const [key, value] of Object.entries(cacheHeaders))
            response.headers.set(key, value);
        },
      },
    },
  );

  // Nada entre criar o cliente e chamar getClaims(): é ele que renova a sessão.
  const { data } = await supabase.auth.getClaims();
  const isPublic = PUBLIC.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  if (!data?.claims && !isPublic) {
    const login = new URL("/login", request.url);
    if (path !== "/") login.searchParams.set("next", path);
    const denied = isApi
      ? NextResponse.json({ error: "unauthorized" }, { status: 401 })
      : NextResponse.redirect(login);
    for (const cookie of response.cookies.getAll()) denied.cookies.set(cookie);
    return denied;
  }

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|webp|ico)$).*)",
  ],
};
