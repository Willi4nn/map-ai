const ZONE = "America/Sao_Paulo";
const DAY = 86_400_000;
// O Brasil não tem horário de verão desde 2019: a diferença é sempre 3 horas.
const OFFSET = 3 * 3_600_000;

/** Número do dia no calendário de São Paulo. */
export function dayNumber(date: Date) {
  const iso = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(date);
  return Date.parse(iso) / DAY;
}

/** Meia-noite em São Paulo, daqui a `days` dias. */
export const midnightIn = (now: Date, days: number) =>
  new Date((dayNumber(now) + days) * DAY + OFFSET);
