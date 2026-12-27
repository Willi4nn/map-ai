import { expect, it } from "vitest";
import { groupByDate } from "./group-by-date";

it("agrupa pelo dia de São Paulo, e não pelo dia em UTC", () => {
  const now = new Date("2026-12-27T01:00:00Z"); // 26/12, 22h em São Paulo
  const dates = [
    "2026-12-27T00:30:00Z",
    "2026-12-26T02:00:00Z",
    "2026-12-20T12:00:00Z",
    "2026-12-01T12:00:00Z",
    "2025-01-01T12:00:00Z",
  ];
  const groups = groupByDate(
    dates.map((d) => ({ updatedAt: new Date(d) })),
    now,
  );
  expect(groups.map((g) => g.label)).toEqual([
    "Hoje",
    "Ontem",
    "Últimos 7 dias",
    "Últimos 30 dias",
    "Mais antigos",
  ]);
});
