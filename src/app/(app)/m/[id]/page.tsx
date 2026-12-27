import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { getMap } from "@/data/maps";
import { forcedStatus } from "@/features/map/forced-status";
import { MapView } from "@/features/map/map-view";
import { requireUser } from "@/lib/auth";

const load = cache(async (id: string) => {
  const user = await requireUser();
  if (!z.uuid().safeParse(id).success) notFound();
  return (await getMap(user, id)) ?? notFound();
});

export async function generateMetadata({
  params,
}: PageProps<"/m/[id]">): Promise<Metadata> {
  const { title } = await load((await params).id);
  return { title };
}

export default async function MapPage({
  params,
  searchParams,
}: PageProps<"/m/[id]">) {
  const map = await load((await params).id);
  const { estado } = await searchParams;

  return (
    <MapView
      key={map.id}
      copy={crypto.randomUUID()}
      map={map}
      forced={forcedStatus(estado)}
    />
  );
}
