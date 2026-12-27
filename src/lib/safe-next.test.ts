import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it.each([
    ["protocolo relativo", "//mal.com"],
    ["barra invertida", "/\\mal.com"],
    ["tab entre as barras", "/\t/mal.com"],
    ["tab no meio do caminho", "/ma\tpas"],
    ["quebra de linha", "/\n/mal.com"],
    ["URL absoluta", "https://mal.com/x"],
    ["javascript:", "javascript:alert(1)"],
    ["ponto-ponto que normaliza para //", "/x/..//mal.com"],
    ["ponto que normaliza para //", "/.//mal.com"],
    ["caminho sem barra inicial", "mapas"],
    ["URL inválida", "//["],
    ["vazio", ""],
    ["null", null],
    ["undefined", undefined],
  ])("recusa %s", (_, next) => {
    expect(safeNext(next, "/inicio")).toBe("/inicio");
  });

  it.each([
    "/",
    "/mapas/123",
    "/mapas?ordem=nome&p=2#topo",
  ])("aceita %s", (next) => {
    expect(safeNext(next, "/inicio")).toBe(next);
  });

  it("mantém URL externa quando é só um parâmetro", () => {
    expect(safeNext("/ir?u=https://mal.com")).toBe("/ir?u=https://mal.com");
  });

  it("usa / como fallback padrão", () => {
    expect(safeNext("//mal.com")).toBe("/");
  });
});
