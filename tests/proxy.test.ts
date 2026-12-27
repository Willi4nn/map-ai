import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const getClaims = vi.hoisted(() => vi.fn());
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getClaims } }),
}));
const { proxy } = await import("@/proxy");

const visit = (path: string, site?: string) =>
  proxy(
    new NextRequest(`http://localhost:3000${path}`, {
      headers: site ? { "sec-fetch-site": site } : {},
    }),
  );
const target = (res: Response) => {
  const url = new URL(res.headers.get("location") ?? "");
  return [url.pathname, url.searchParams.get("next")];
};

beforeEach(() => {
  getClaims.mockReset().mockResolvedValue({ data: null });
});

it("sem sessão, o login guarda para onde a pessoa ia", async () => {
  expect(target(await visit("/"))).toEqual(["/login", null]);
  expect(target(await visit("/m/1?galho=2&aba=quiz"))).toEqual([
    "/login",
    "/m/1?galho=2&aba=quiz",
  ]);
  expect(target(await visit("/m/1/export"))).toEqual(["/login", "/m/1"]);
});

it("tela pública abre sem sessão, com CSP", async () => {
  const res = await visit("/login");
  expect(res.headers.get("location")).toBeNull();
  expect(res.headers.get("Content-Security-Policy")).toContain("'nonce-");
});

it.each([
  "cross-site",
  "same-site",
  "none",
  undefined,
])("API recusa chamada de fora: %s", async (site) => {
  getClaims.mockResolvedValue({ data: { claims: { sub: "u" } } });
  expect((await visit("/api/nodes/1/expand", site)).status).toBe(403);
});

it("API do próprio site: 401 sem sessão, passa com sessão", async () => {
  expect((await visit("/api/nodes/1/expand", "same-origin")).status).toBe(401);
  getClaims.mockResolvedValue({ data: { claims: { sub: "u" } } });
  expect((await visit("/api/nodes/1/expand", "same-origin")).status).toBe(200);
});
