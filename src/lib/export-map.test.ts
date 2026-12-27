import { describe, expect, it } from "vitest";
import { exportMap } from "./export-map";

const node = (
  id: string,
  parentId: string | null,
  position = 0,
  title = id,
) => ({ id, parentId, position, title, summary: "" });

/** Lê os títulos de volta e devolve filho → pai, pelos números. */
function parents(markdown: string) {
  const titles = [...markdown.matchAll(/^(#+) (?:([\d.]+)\. )?(.+)$/gm)];
  const byNumber = new Map(titles.map(([, , n = "", t]) => [n, t]));
  return Object.fromEntries(
    titles.map(([, , n = "", t]) => [
      t,
      n ? byNumber.get(n.split(".").slice(0, -1).join(".")) : null,
    ]),
  );
}

describe("exportMap", () => {
  it("aninha os títulos na ordem da posição", () => {
    const nodes = [
      node("b", "r", 1),
      node("a2", "a", 1),
      node("r", null),
      node("a", "r", 0),
      node("a1", "a", 0),
    ];
    const titles = exportMap(nodes, new Map()).match(/^#.+$/gm);
    expect(titles).toEqual([
      "# r",
      "## 1. a",
      "### 1.1. a1",
      "### 1.2. a2",
      "## 2. b",
    ]);
  });

  it("mantém a hierarquia até o nível 12", () => {
    const nodes = Array.from({ length: 13 }, (_, i) =>
      node(`n${i}`, i ? `n${i - 1}` : null),
    );
    const expected = Object.fromEntries(
      nodes.map((n) => [n.title, n.parentId]),
    );
    expect(parents(exportMap(nodes, new Map()))).toEqual(expected);
  });

  it("título dentro da aula não vira galho", () => {
    const lesson = "### Ideia\n\n```\n# comentário\n```\n\n## Fim";
    const text = exportMap([node("r", null)], new Map([["r", lesson]]));
    expect(text).toContain("**Ideia**");
    expect(text).toContain("**Fim**");
    expect(text).toContain("```\n# comentário\n```");
    expect(text).toContain("A IA pode errar");
  });

  it("título com HTML ou quebra de linha continua sendo um título só", () => {
    const evil = "<img src=x>\n# Outro";
    const text = exportMap([node("r", null, 0, evil)], new Map());
    expect(text).toBe("# \\<img src=x\\> \\# Outro\n");
  });

  it("aula não leva imagem nem HTML, mas o código fica igual", () => {
    const lesson = "![x](https://evil.example) <script> e `<b>` e 1 < 2";
    const text = exportMap([node("r", null)], new Map([["r", lesson]]));
    expect(text).toContain(
      "[x](https://evil.example) \\<script> e `<b>` e 1 < 2",
    );
    expect(text).not.toContain("![");
  });
});
