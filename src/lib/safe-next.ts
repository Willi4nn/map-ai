const BASE = "http://localhost";

/** Devolve um caminho interno seguro para redirecionar, ou o fallback. */
export function safeNext(
  next: string | null | undefined,
  fallback = "/",
): string {
  // O navegador lê "\" como "/" e ignora tab e quebra de linha em URLs.
  if (!next?.startsWith("/") || /[\\\t\r\n]/.test(next)) return fallback;
  if (!URL.canParse(next, BASE)) return fallback;

  const url = new URL(next, BASE);
  // "/x/..//mal.com" vira "//mal.com" depois de normalizado.
  if (url.origin !== BASE || url.pathname.startsWith("//")) return fallback;

  return url.pathname + url.search + url.hash;
}
