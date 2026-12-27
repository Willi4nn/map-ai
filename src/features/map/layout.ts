import { hierarchy, tree } from "d3-hierarchy";

export type MapNode = { id: string; parentId: string | null; position: number };
export type Placed = { id: string; x: number; y: number; side: -1 | 1 };

export const NODE_WIDTH = 240;
export const NODE_HEIGHT = 72;
const COLUMN = NODE_WIDTH + 72;
const ROW = NODE_HEIGHT + 20;

/** Raiz no centro, metade dos galhos à direita e metade à esquerda. */
export function layoutMap(
  nodes: MapNode[],
  collapsed: ReadonlySet<string> = new Set(),
): Placed[] {
  const root = nodes.find((n) => n.parentId === null);
  if (!root) return [];

  const childrenOf = Map.groupBy(nodes, (n) => n.parentId);
  const kids = (id: string) =>
    collapsed.has(id)
      ? []
      : (childrenOf.get(id) ?? []).toSorted((a, b) => a.position - b.position);

  const first = kids(root.id);
  const half = Math.ceil(first.length / 2);
  const sides = [
    [1, first.slice(0, half)],
    [-1, first.slice(half)],
  ] as const;

  const placed: Placed[] = [{ id: root.id, x: 0, y: 0, side: 1 }];
  for (const [side, branches] of sides) {
    const h = hierarchy(root, (n) =>
      n.id === root.id ? [...branches] : kids(n.id),
    );
    const t = tree<MapNode>().nodeSize([ROW, COLUMN])(h);
    for (const n of t.descendants()) {
      if (n.depth > 0)
        placed.push({ id: n.data.id, x: side * n.y, y: n.x - t.x, side });
    }
  }
  return placed;
}
