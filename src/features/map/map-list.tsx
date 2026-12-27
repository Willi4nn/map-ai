"use client";

import { CaretRightIcon } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { Branch } from "./branch-node";
import { branchLabel, type Progress, STATUS } from "./tree";
import { useCollapsed } from "./use-collapsed";

type Props = {
  branches: Branch[]; // salvos e provisórios juntos
  pending: ReadonlySet<string>;
  progress: ReadonlyMap<string, Progress>;
  selectedId: string | null;
  onSelect: (id: string) => void;
};

/** Os mesmos galhos do mapa, em lista recuada. */
export function MapList({
  branches,
  pending,
  progress,
  selectedId,
  onSelect,
}: Props) {
  const [collapsed, toggle] = useCollapsed(branches, selectedId);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (selectedId)
      list.current
        ?.querySelector(`[data-branch="${CSS.escape(selectedId)}"]`)
        ?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  const childrenOf = Map.groupBy(
    branches.toSorted((a, b) => a.position - b.position),
    (b) => b.parentId,
  );

  const render = (branch: Branch, depth: number) => {
    const children = childrenOf.get(branch.id) ?? [];
    const open = !collapsed.has(branch.id);
    const own = progress.get(branch.id);
    return (
      <li key={branch.id} className="min-w-0">
        <div className="flex min-w-0 items-stretch gap-1">
          {children.length > 0 ? (
            <button
              type="button"
              className="flex w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              aria-expanded={open}
              aria-label={`${open ? "Recolher" : "Abrir"} ${children.length} subgalhos de ${branch.title}`}
              onClick={() => toggle(branch.id)}
            >
              <CaretRightIcon
                aria-hidden
                className={cn(
                  "transition-transform motion-reduce:transition-none",
                  open && "rotate-90",
                )}
              />
            </button>
          ) : (
            <span className="w-9 shrink-0" />
          )}
          <button
            type="button"
            data-branch={branch.id}
            aria-current={branch.id === selectedId ? "true" : undefined}
            aria-label={branchLabel(branch, children.length, own)}
            onClick={() => onSelect(branch.id)}
            className={cn(
              "flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-transparent px-3 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
              branch.id === selectedId && "border-foreground",
              pending.has(branch.id) && "border-border border-dashed",
            )}
          >
            <span
              className={cn(
                "min-w-0 flex-1 break-words",
                depth === 0 && "font-semibold",
              )}
            >
              {branch.title}
            </span>
            {children.length > 0 && !open ? (
              <span className="shrink-0 rounded-full border px-2 text-xs tabular-nums">
                +{children.length}
              </span>
            ) : null}
            {own?.total ? (
              <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
                {own.mastered}/{own.total}
              </span>
            ) : null}
            {branch.status === "new" ? null : (
              <span className="shrink-0 text-muted-foreground text-xs">
                {STATUS[branch.status]}
              </span>
            )}
          </button>
        </div>
        {children.length > 0 && open ? (
          // Depois do 6º nível o recuo para, para caber no celular.
          <ul className={cn(depth < 6 && "pl-4")}>
            {children.map((child) => render(child, depth + 1))}
          </ul>
        ) : null}
      </li>
    );
  };

  return (
    <ul
      ref={list}
      aria-label="Galhos do mapa"
      className="mx-auto w-full max-w-3xl p-2 pb-6"
    >
      {(childrenOf.get(null) ?? []).map((root) => render(root, 0))}
    </ul>
  );
}
