import { beforeEach, describe, expect, it, vi } from "vitest";
import { AnswerKey, PublicQuiz } from "@/data/content-body";

const mocks = vi.hoisted(() => ({
  user: { sub: "u", aal: "aal1" },
  gradeQuiz: vi.fn(),
  addMainBranch: vi.fn(),
  getExport: vi.fn(),
  getUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  requireUser: async () => mocks.user,
  getUser: mocks.getUser,
}));
vi.mock("@/data/maps", () => ({
  createMap: vi.fn(),
  getExport: mocks.getExport,
}));
vi.mock("@/data/nodes", () => ({
  getContent: vi.fn(),
  gradeQuiz: mocks.gradeQuiz,
  addMainBranch: mocks.addMainBranch,
}));

const { submitQuiz, acceptSuggestion } = await import("@/features/map/actions");
const { GET } = await import("@/app/(app)/m/[id]/export/route");
const ID = "0b0e7f0e-6f0a-4c43-9d0e-3f0a4c439d0e";
const download = (id: string) =>
  GET(new Request("http://localhost"), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.gradeQuiz.mockReset().mockResolvedValue("stale");
  mocks.addMainBranch.mockReset().mockResolvedValue("limit");
  mocks.getExport.mockReset().mockResolvedValue(null);
  mocks.getUser.mockReset().mockResolvedValue(mocks.user);
});

describe("quiz", () => {
  it("o que vai para a tela não tem o gabarito", () => {
    const body = { questions: [{ question: "P?", options: ["a"], answer: 0 }] };
    expect(PublicQuiz.parse(body)).toEqual({
      questions: [{ question: "P?", options: ["a"] }],
    });
    expect(AnswerKey.parse(body)).toEqual(body);
  });

  it("não corrige id ou respostas inválidas", async () => {
    expect(await submitQuiz("1 or 1=1", ["a"])).toBeNull();
    expect(await submitQuiz(ID, [])).toBeNull();
    expect(await submitQuiz(ID, Array(6).fill("a"))).toBeNull();
    expect(await submitQuiz(ID, [{ a: 1 } as never])).toBeNull();
    expect(mocks.gradeQuiz).not.toHaveBeenCalled();
    expect(await submitQuiz(ID, ["a"])).toBe("stale");
  });

  it("banco fora do ar vira null, sem a resposta no log", async () => {
    mocks.gradeQuiz.mockRejectedValue(new Error("SEGREDO"));
    expect(await submitQuiz(ID, ["SEGREDO"])).toBeNull();
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).not.toContain("SEGREDO");
  });
});

describe("aceitar sugestão", () => {
  it("confere tamanho e leva só título e resumo", async () => {
    const send = (title: string) =>
      acceptSuggestion(ID, { title, summary: "s", depth: 9 } as never);
    expect(await send(" ")).toBeNull();
    expect(await send("a".repeat(81))).toBeNull();
    expect(mocks.addMainBranch).not.toHaveBeenCalled();
    expect(await send("Ok")).toBe("limit");
    expect(mocks.addMainBranch).toHaveBeenCalledWith(mocks.user, ID, {
      title: "Ok",
      summary: "s",
    });
  });
});

describe("exportar", () => {
  it("sem sessão é 401; mapa de outra pessoa ou id inválido é 404", async () => {
    expect((await download(ID)).status).toBe(404);
    expect((await download("x")).status).toBe(404);
    mocks.getUser.mockResolvedValue(null);
    expect((await download(ID)).status).toBe(401);
    expect(mocks.getExport).toHaveBeenCalledOnce();
  });

  it("baixa um arquivo com nome limpo", async () => {
    const node = { id: "r", parentId: null, summary: "", position: 0 };
    mocks.getExport.mockResolvedValue({
      title: 'Ação "\r\n../x',
      nodes: [{ ...node, title: "Ação" }],
      lessons: new Map(),
    });
    const res = await download(ID);
    expect(await res.text()).toBe("# Ação\n");
    expect(res.headers.get("Content-Disposition")).toBe(
      `attachment; filename="mapa.md"; filename*=UTF-8''${encodeURIComponent("Ação x.md")}`,
    );
  });
});
