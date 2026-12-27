import type { MapNode } from "./layout";

type Status = "new" | "learning" | "mastered";
export type Progress = { mastered: number; total: number };

export const STATUS = {
  new: "novo",
  learning: "aprendendo",
  mastered: "dominado",
} as const;

/** O mapa em ordem de leitura: cada galho antes dos filhos, pela posição. */
export function outline<T extends MapNode>(
  nodes: T[],
): { node: T; depth: number }[] {
  const childrenOf = Map.groupBy(
    nodes.toSorted((a, b) => a.position - b.position),
    (n) => n.parentId,
  );
  const visit = (node: T, depth: number): { node: T; depth: number }[] => [
    { node, depth },
    ...(childrenOf.get(node.id) ?? []).flatMap((c) => visit(c, depth + 1)),
  ];
  return (childrenOf.get(null) ?? []).flatMap((root) => visit(root, 0));
}

/** Quantos dos que estão abaixo de cada galho já foram dominados. */
export function progressOf(
  nodes: (MapNode & { status: Status })[],
): ReadonlyMap<string, Progress> {
  const progress = new Map<string, Progress>();
  // De trás para a frente, os filhos já estão somados quando chega a vez do pai.
  for (const { node } of outline(nodes).reverse()) {
    const own = progress.get(node.id) ?? { mastered: 0, total: 0 };
    progress.set(node.id, own);
    if (node.parentId === null) continue;
    const parent = progress.get(node.parentId) ?? { mastered: 0, total: 0 };
    progress.set(node.parentId, {
      mastered:
        parent.mastered + own.mastered + (node.status === "mastered" ? 1 : 0),
      total: parent.total + own.total + 1,
    });
  }
  return progress;
}

/** Próximo galho da trilha que falta dominar. No fim, volta ao começo. */
export function nextBranch<T extends MapNode & { status: Status }>(
  nodes: T[],
  currentId: string,
): T | null {
  const trail = outline(nodes).map(({ node }) => node);
  const at = trail.findIndex((n) => n.id === currentId);
  const pending = (n: T) =>
    n.parentId !== null && n.status !== "mastered" && n.id !== currentId;
  return trail.slice(at + 1).find(pending) ?? trail.find(pending) ?? null;
}

/** O que o leitor de tela lê em cada galho, no mapa e na lista. */
export function branchLabel(
  { title, status }: { title: string; status: Status },
  children: number,
  progress: Progress | undefined,
) {
  const base = `${title}, ${STATUS[status]}, ${children} subgalhos`;
  return progress?.total
    ? `${base}, ${progress.mastered} de ${progress.total} dominados`
    : base;
}

/** Os que estão recolhidos, menos o caminho até `id`, que precisa aparecer. */
export function reveal(
  nodes: MapNode[],
  collapsed: ReadonlySet<string>,
  id: string | null,
): ReadonlySet<string> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const path = new Set<string>();
  for (let n = byId.get(id ?? ""); n?.parentId; n = byId.get(n.parentId))
    path.add(n.parentId);
  return path.isDisjointFrom(collapsed)
    ? collapsed
    : collapsed.difference(path);
}

export type ArrowKey = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

/** Mapa grande abre com o nível 3 em diante recolhido. A raiz é o nível 0. */
export function initialCollapsed(
  nodes: MapNode[],
  limit = 60,
): ReadonlySet<string> {
  if (nodes.length <= limit) return new Set();

  const childrenOf = Map.groupBy(nodes, (n) => n.parentId);
  const collapsed = new Set<string>();
  let level = childrenOf.get(null) ?? [];
  for (let depth = 0; level.length > 0; depth++) {
    const next = level.flatMap((n) => childrenOf.get(n.id) ?? []);
    if (depth >= 2)
      for (const n of level) if (childrenOf.has(n.id)) collapsed.add(n.id);
    level = next;
  }
  return collapsed;
}

/** Galho para onde a seta leva, só entre os que estão na tela. */
export function neighbor(
  nodes: MapNode[],
  placed: { id: string; side: -1 | 1 }[],
  from: string,
  key: ArrowKey,
): string | null {
  const side = new Map(placed.map((p) => [p.id, p.side]));
  const current = nodes.find((n) => n.id === from);
  const currentSide = side.get(from);
  if (!current || !currentSide) return null;

  const visible = nodes
    .filter((n) => side.has(n.id))
    .toSorted((a, b) => a.position - b.position);

  if (key === "ArrowUp" || key === "ArrowDown") {
    // Irmãos da raiz ficam dos dois lados: anda só no lado em que está.
    const siblings = visible.filter(
      (n) => n.parentId === current.parentId && side.get(n.id) === currentSide,
    );
    const step = key === "ArrowUp" ? -1 : 1;
    const index = siblings.findIndex((n) => n.id === from);
    return siblings[index + step]?.id ?? null;
  }

  const direction = key === "ArrowRight" ? 1 : -1;
  if (current.parentId !== null && direction !== currentSide)
    return current.parentId;
  return (
    visible.find((n) => n.parentId === from && side.get(n.id) === direction)
      ?.id ?? null
  );
}
