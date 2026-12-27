import { describe, expect, it } from "vitest";
import type { MapNode } from "@/lib/branch";
import { layoutMap, NODE_HEIGHT, NODE_WIDTH } from "./layout";
import { initialCollapsed, neighbor } from "./tree";

const node = (id: string, parentId: string | null, position = 0): MapNode => ({
  id,
  parentId,
  position,
});

/** Sorteio com semente: a falha se repete com o mesmo número. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function randomMap(seed: number, size: number): MapNode[] {
  const next = random(seed);
  const nodes = [node("0", null)];
  for (let i = 1; i < size; i++) {
    const parent = Math.floor(next() * i);
    nodes.push(node(String(i), String(parent), Math.floor(next() * 5)));
  }
  return nodes;
}

function visibleIds(nodes: MapNode[], collapsed: ReadonlySet<string>) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return nodes
    .filter((n) => {
      for (let p = n.parentId; p !== null; p = byId.get(p)?.parentId ?? null)
        if (collapsed.has(p)) return false;
      return true;
    })
    .map((n) => n.id)
    .toSorted();
}

function overlaps(placed: ReturnType<typeof layoutMap>) {
  const found: string[] = [];
  placed.forEach((a, i) => {
    for (const b of placed.slice(i + 1))
      if (
        Math.abs(a.x - b.x) < NODE_WIDTH &&
        Math.abs(a.y - b.y) < NODE_HEIGHT - 0.001
      )
        found.push(`${a.id} x ${b.id}`);
  });
  return found;
}

describe("layoutMap", () => {
  it("aceita mapa vazio", () => {
    expect(layoutMap([])).toEqual([]);
  });

  it("põe a raiz sozinha no centro", () => {
    expect(layoutMap([node("r", null)])).toEqual([
      { id: "r", x: 0, y: 0, side: 1 },
    ]);
  });

  it("divide os galhos entre os dois lados, na ordem da posição", () => {
    const placed = layoutMap([
      node("r", null),
      node("c", "r", 2),
      node("a", "r", 0),
      node("b", "r", 1),
    ]);
    const side = Object.fromEntries(placed.map((p) => [p.id, Math.sign(p.x)]));
    expect(side).toEqual({ r: 0, a: 1, b: 1, c: -1 });
  });

  it("esconde os descendentes do galho recolhido", () => {
    const nodes = [
      node("r", null),
      node("a", "r"),
      node("b", "a"),
      node("c", "b"),
    ];
    const ids = layoutMap(nodes, new Set(["a"])).map((p) => p.id);
    expect(ids).toEqual(["r", "a"]);
  });

  it.each(
    Array.from({ length: 60 }, (_, seed) => seed),
  )("mapa sorteado %i: nenhum galho some nem se sobrepõe", (seed) => {
    const next = random(seed + 1000);
    const nodes = randomMap(seed, 2 + Math.floor(next() * 150));
    const collapsed = new Set(
      nodes.filter(() => next() < 0.15).map((n) => n.id),
    );
    for (const set of [new Set<string>(), collapsed]) {
      const placed = layoutMap(nodes, set);
      expect(placed.map((p) => p.id).toSorted()).toEqual(
        visibleIds(nodes, set),
      );
      expect(overlaps(placed)).toEqual([]);
    }
  });
});

describe("initialCollapsed", () => {
  it("deixa mapa de até 60 galhos aberto", () => {
    expect(initialCollapsed(randomMap(1, 60)).size).toBe(0);
  });

  it("esconde o nível 3 em diante acima de 60", () => {
    const nodes = [node("r", null), node("a", "r"), node("b", "a")];
    for (let i = 0; i < 60; i++) nodes.push(node(`c${i}`, "b", i));
    const ids = layoutMap(nodes, initialCollapsed(nodes)).map((p) => p.id);
    expect(ids).toEqual(["r", "a", "b"]);
  });
});

describe("neighbor", () => {
  const nodes = [
    node("r", null),
    node("a", "r", 0),
    node("b", "r", 1),
    node("c", "r", 2),
    node("d", "r", 3),
    node("a1", "a"),
    node("c1", "c"),
  ];
  const go = (from: string, key: Parameters<typeof neighbor>[3]) =>
    neighbor(nodes, layoutMap(nodes), from, key);

  it("anda entre pai e filho dos dois lados", () => {
    expect(go("r", "ArrowRight")).toBe("a");
    expect(go("a", "ArrowRight")).toBe("a1");
    expect(go("a1", "ArrowLeft")).toBe("a");
    expect(go("r", "ArrowLeft")).toBe("c");
    expect(go("c", "ArrowLeft")).toBe("c1");
    expect(go("c1", "ArrowRight")).toBe("c");
  });

  it("anda entre irmãos do mesmo lado e para no fim", () => {
    expect(go("a", "ArrowDown")).toBe("b");
    expect(go("b", "ArrowDown")).toBeNull();
    expect(go("d", "ArrowUp")).toBe("c");
  });

  it("não entra em galho recolhido", () => {
    const placed = layoutMap(nodes, new Set(["a"]));
    expect(neighbor(nodes, placed, "a", "ArrowRight")).toBeNull();
  });
});
