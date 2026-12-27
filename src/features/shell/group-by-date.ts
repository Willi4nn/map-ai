import { dayNumber } from "@/lib/calendar";

function label(days: number) {
  if (days <= 0) return "Hoje";
  if (days === 1) return "Ontem";
  if (days <= 7) return "Últimos 7 dias";
  if (days <= 30) return "Últimos 30 dias";
  return "Mais antigos";
}

/** Agrupa por data. Espera a lista já em ordem, do mais novo ao mais antigo. */
export function groupByDate<T extends { updatedAt: Date }>(
  items: T[],
  now: Date,
): { label: string; items: T[] }[] {
  const today = dayNumber(now);
  const groups = Map.groupBy(items, (item) =>
    label(today - dayNumber(item.updatedAt)),
  );
  return [...groups].map(([label, items]) => ({ label, items }));
}
