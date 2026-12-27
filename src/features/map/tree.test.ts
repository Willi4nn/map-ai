import { describe, expect, it } from "vitest";
import { outline } from "@/lib/branch";
import { nextBranch, progressOf, reveal } from "./tree";

type Status = "new" | "learning" | "mastered";
const node = (
  id: string,
  parentId: string | null,
  position = 0,
  status: Status = "new",
) => ({ id, parentId, position, status });

const map = [
  node("r", null),
  node("b", "r", 1, "mastered"),
  node("a", "r", 0, "mastered"),
  node("a2", "a", 1),
  node("a1", "a", 0, "mastered"),
  node("a1x", "a1", 0, "learning"),
];

describe("outline", () => {
  it("lê do começo ao fim, cada galho antes dos filhos", () => {
    const read = outline(map).map(({ node, depth }) => `${depth}${node.id}`);
    expect(read).toEqual(["0r", "1a", "2a1", "3a1x", "2a2", "1b"]);
  });
});

describe("progressOf", () => {
  it("conta os dominados abaixo, sem contar o próprio galho", () => {
    const progress = Object.fromEntries(progressOf(map));
    expect(progress.r).toEqual({ mastered: 3, total: 5 });
    expect(progress.a).toEqual({ mastered: 1, total: 3 });
    expect(progress.a1).toEqual({ mastered: 0, total: 1 });
    expect(progress.b).toEqual({ mastered: 0, total: 0 });
  });
});

describe("nextBranch", () => {
  it("pula os dominados e volta ao começo no fim da trilha", () => {
    expect(nextBranch(map, "r")?.id).toBe("a1x");
    expect(nextBranch(map, "a1x")?.id).toBe("a2");
    expect(nextBranch(map, "b")?.id).toBe("a1x");
  });

  it("nunca sugere a raiz nem o próprio galho", () => {
    const small = [node("r", null), node("a", "r")];
    expect(nextBranch(small, "a")).toBeNull();
  });
});

describe("reveal", () => {
  it("abre só o caminho até o galho", () => {
    const collapsed = new Set(["a", "a1", "b"]);
    expect([...reveal(map, collapsed, "a1x")]).toEqual(["b"]);
    expect(reveal(map, collapsed, null)).toBe(collapsed);
  });
});
