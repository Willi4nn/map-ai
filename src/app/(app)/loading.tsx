import { Skeleton } from "@/components/ui/skeleton";
import { TopBar } from "@/features/shell/top-bar";

export default function Loading() {
  return (
    <>
      <TopBar />
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
        <output className="sr-only">Carregando…</output>
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </>
  );
}
