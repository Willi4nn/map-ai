"use client";

import type { Branch } from "./branch-node";

// Ao "voltar", o Next mostra a cópia da página que ele guardou, sem o que mudou
// depois. router.refresh() resolveria, mas mudar a URL enquanto ele roda recarrega
// a página inteira e cancela a geração em andamento.
const changed = new Map<string, Branch[]>();
let homeIsOld = false;

/** `copy` muda a cada vez que o servidor monta a página. */
export const latestBranches = (copy: string, branches: Branch[]) =>
  changed.get(copy) ?? branches;

export function rememberBranches(copy: string, branches: Branch[]) {
  changed.set(copy, branches);
  homeIsOld = true;
}

/** Diz, uma vez só, se a tela inicial precisa buscar as revisões de novo. */
export function takeHomeIsOld() {
  const old = homeIsOld;
  homeIsOld = false;
  return old;
}
