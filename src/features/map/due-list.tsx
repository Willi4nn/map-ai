import Link from "next/link";

export type DueItem = {
  id: string;
  mapId: string;
  title: string;
  mapTitle: string;
  when: string;
};

/** Revisões vencidas, da mais atrasada à mais recente. */
export function DueList({ items }: { items: DueItem[] }) {
  return (
    <section
      aria-labelledby="revisar"
      className="flex w-full max-w-3xl flex-col gap-2"
    >
      <h2 id="revisar" className="font-medium text-sm">
        Para revisar hoje
      </h2>
      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Nada vencido. Os galhos voltam aqui depois que você faz o quiz.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map(({ id, mapId, title, mapTitle, when }) => (
            <li key={id}>
              <Link
                href={`/m/${mapId}?galho=${id}&aba=quiz`}
                className="flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{title}</span>
                  <span className="block truncate text-muted-foreground text-sm">
                    {mapTitle}
                  </span>
                </span>
                <span className="shrink-0 text-muted-foreground text-sm">
                  {when}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
