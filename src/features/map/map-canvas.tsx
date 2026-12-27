"use client";

import {
  type AriaLabelConfig,
  Background,
  Controls,
  type Edge,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import {
  type KeyboardEvent,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
} from "react";
import type { Branch } from "@/lib/branch";
import { type BranchFlowNode, BranchNode } from "./branch-node";
import { layoutMap, NODE_HEIGHT, NODE_WIDTH } from "./layout";
import { type ArrowKey, branchLabel, neighbor, type Progress } from "./tree";
import { useCollapsed } from "./use-collapsed";

const nodeTypes = { branch: BranchNode };
const FIT = { padding: "10%", maxZoom: 1, duration: 250 } as const;

const ARIA_LABELS: Partial<AriaLabelConfig> = {
  "node.a11yDescription.default":
    "Pressione Enter para abrir o painel do galho e use as setas para andar pelo mapa.",
  "node.a11yDescription.keyboardDisabled":
    "Pressione Enter para abrir o painel do galho e use as setas para andar pelo mapa.",
  "node.a11yDescription.ariaLiveMessage": () => "",
  "edge.a11yDescription.default": "Ligação entre galhos.",
  "controls.ariaLabel": "Controles do mapa",
  "controls.zoomIn.ariaLabel": "Aproximar",
  "controls.zoomOut.ariaLabel": "Afastar",
  "controls.fitView.ariaLabel": "Ver o mapa inteiro",
  "controls.interactive.ariaLabel": "Travar ou liberar o mapa",
  "minimap.ariaLabel": "Miniatura do mapa",
  "handle.ariaLabel": "Ponto de ligação",
};

type Props = {
  branches: Branch[]; // salvos e provisórios juntos
  pending: ReadonlySet<string>;
  progress: ReadonlyMap<string, Progress>;
  selectedId: string | null;
  onSelect: (id: string) => void;
};

function Canvas({ branches, pending, progress, selectedId, onSelect }: Props) {
  const [collapsed, onToggle] = useCollapsed(branches, selectedId);
  const { fitView } = useReactFlow();
  const container = useRef<HTMLDivElement>(null);

  const { nodes, edges, placed } = useMemo(() => {
    const byId = new Map(branches.map((b) => [b.id, b]));
    const children = Map.groupBy(branches, (b) => b.parentId);
    const placed = layoutMap(branches, collapsed);

    const nodes = placed.map(({ id, x, y, side }): BranchFlowNode => {
      const branch = byId.get(id) as Branch;
      const childCount = children.get(id)?.length ?? 0;
      return {
        id,
        type: "branch",
        position: { x, y },
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        selected: id === selectedId,
        ariaLabel: branchLabel(branch, childCount, progress.get(id)),
        data: {
          branch,
          side,
          pending: pending.has(id),
          childCount,
          progress: progress.get(id),
          collapsed: collapsed.has(id),
          onToggle,
        },
      };
    });
    const edges = placed.flatMap(({ id, side }): Edge[] => {
      const source = byId.get(id)?.parentId;
      return source
        ? [
            {
              id: `e-${id}`,
              source,
              target: id,
              sourceHandle: side === 1 ? "right" : "left",
            },
          ]
        : [];
    });
    return { nodes, edges, placed };
  }, [branches, pending, progress, selectedId, collapsed, onToggle]);

  // Chegou galho novo: enquadra o pai e os irmãos dele, não o mapa inteiro.
  const seen = useRef(branches.length);
  const frameNewest = useEffectEvent((size: number) => {
    const grew = size > seen.current;
    seen.current = size;
    const parentId = branches[size - 1]?.parentId;
    if (!grew || !parentId) return;
    const around = branches.filter(
      (b) => b.id === parentId || b.parentId === parentId,
    );
    fitView({ ...FIT, nodes: around.map(({ id }) => ({ id })) });
  });
  useEffect(() => frameNewest(branches.length), [branches.length]);

  // Escolhido por fora do mapa ("Próximo galho"): traz para a tela, com o pai e os filhos.
  const showSelected = useEffectEvent((id: string | null) => {
    if (id === null) {
      fitView(FIT); // "Ver mapa inteiro"
      return;
    }
    const view = container.current?.getBoundingClientRect();
    const node = container.current
      ?.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`)
      ?.getBoundingClientRect();
    const visible =
      view &&
      node &&
      node.left >= view.left &&
      node.right <= view.right &&
      node.top >= view.top &&
      node.bottom <= view.bottom;
    if (visible) return;
    const parentId = branches.find((b) => b.id === id)?.parentId;
    const around = branches.filter(
      (b) => b.id === id || b.id === parentId || b.parentId === id,
    );
    fitView({ ...FIT, nodes: around.map((b) => ({ id: b.id })) });
  });
  const opened = useRef(false);
  useEffect(() => {
    // Ao abrir, o fitView do próprio mapa já enquadra tudo.
    if (opened.current) showSelected(selectedId);
    opened.current = true;
  }, [selectedId]);

  const focusNode = (id: string) => {
    const node = container.current?.querySelector<HTMLElement>(
      `.react-flow__node[data-id="${CSS.escape(id)}"]`,
    );
    node?.focus();
    return Boolean(node);
  };

  const onKeyDown = async (event: KeyboardEvent<HTMLDivElement>) => {
    if (!event.key.startsWith("Arrow")) return;
    const target = event.target as HTMLElement;
    if (!target.matches(".react-flow__node")) return;
    const from = target.dataset.id;
    if (!from) return;

    event.preventDefault();
    const to = neighbor(branches, placed, from, event.key as ArrowKey);
    if (!to || focusNode(to)) return;
    // Em mapa grande, galho fora da tela só existe depois de enquadrado.
    await fitView({ ...FIT, duration: 0, nodes: [{ id: from }, { id: to }] });
    requestAnimationFrame(() => focusNode(to));
  };

  return (
    <ReactFlow
      ref={container}
      onKeyDown={onKeyDown}
      ariaLabelConfig={ARIA_LABELS}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      // Clique, toque ou Enter no teclado chegam aqui como mudança de seleção.
      onNodesChange={(changes) => {
        const picked = changes
          .getByType("select")
          .find((change) => change.selected);
        if (picked) onSelect(picked.id);
      }}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      deleteKeyCode={null}
      onlyRenderVisibleElements={branches.length > 200}
      minZoom={0.2}
      fitView
      fitViewOptions={FIT}
    >
      <Background />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}

export function MapCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
