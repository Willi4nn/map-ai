"use client";

import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import type { Progress } from "./tree";

export type Branch = {
  id: string;
  parentId: string | null;
  title: string;
  summary: string;
  position: number;
  status: "new" | "learning" | "mastered";
  reviewAt?: Date | null;
};

type Data = {
  branch: Branch;
  side: -1 | 1;
  pending: boolean;
  childCount: number;
  progress?: Progress;
  collapsed: boolean;
  onToggle: (id: string) => void;
};
export type BranchFlowNode = Node<Data, "branch">;

export function BranchNode({ data, selected }: NodeProps<BranchFlowNode>) {
  const { branch, side, pending, childCount, progress, collapsed, onToggle } =
    data;
  const isRoot = branch.parentId === null;

  return (
    <div
      data-pending={pending}
      data-selected={selected}
      data-status={branch.status}
      className="relative flex h-full items-center rounded-2xl border bg-background px-4 text-foreground text-sm data-[pending=true]:border-dashed data-[selected=true]:border-foreground data-[status=mastered]:bg-muted"
    >
      {isRoot ? null : (
        <Handle
          type="target"
          position={side === 1 ? Position.Left : Position.Right}
        />
      )}
      <span className="min-w-0">
        <span className="line-clamp-2 font-medium">{branch.title}</span>
        {progress?.total ? (
          <span className="block text-muted-foreground text-xs tabular-nums">
            {progress.mastered}/{progress.total} dominados
          </span>
        ) : null}
      </span>
      {/* A raiz tem duas saídas, uma para cada lado. */}
      {isRoot || side === -1 ? (
        <Handle id="left" type="source" position={Position.Left} />
      ) : null}
      {isRoot || side === 1 ? (
        <Handle id="right" type="source" position={Position.Right} />
      ) : null}
      {!isRoot && childCount > 0 ? (
        <button
          type="button"
          className="nodrag nopan ml-auto rounded-full border px-2 text-xs"
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? "Abrir" : "Recolher"} ${childCount} subgalhos de ${branch.title}`}
          onClick={(event) => {
            event.stopPropagation();
            onToggle(branch.id);
          }}
        >
          {collapsed ? `+${childCount}` : "−"}
        </button>
      ) : null}
    </div>
  );
}
