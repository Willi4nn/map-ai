"use client";

import { useState } from "react";
import type { MapNode } from "@/lib/branch";
import { initialCollapsed, reveal } from "./tree";

/** Galhos recolhidos. O escolhido sempre aparece: abre o caminho até ele. */
export function useCollapsed(nodes: MapNode[], selectedId: string | null) {
  const [shown, setShown] = useState(selectedId);
  const [collapsed, setCollapsed] = useState(() =>
    reveal(nodes, initialCollapsed(nodes), selectedId),
  );
  if (shown !== selectedId) {
    setShown(selectedId);
    setCollapsed(reveal(nodes, collapsed, selectedId));
  }
  const toggle = (id: string) =>
    setCollapsed((old) => old.symmetricDifference(new Set([id])));
  return [collapsed, toggle] as const;
}
