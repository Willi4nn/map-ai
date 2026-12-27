export type BranchStatus = "new" | "learning" | "mastered";
export type MapNode = { id: string; parentId: string | null; position: number };
export type Branch = MapNode & {
  title: string;
  summary: string;
  status: BranchStatus;
  reviewAt?: Date | null;
};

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
