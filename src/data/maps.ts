import "server-only";
import { and, asc, desc, eq, lte } from "drizzle-orm";
import { type Session, withUser } from "@/db/client";
import { maps, nodeContents, nodes } from "@/db/schema";
import type { Branch } from "@/lib/branch";
import { LessonBody } from "./content-body";
import { consumeQuota, MAP_QUOTAS, type Quota } from "./quota";

export type MapSummary = { id: string; title: string; updatedAt: Date };

export function listMaps(user: Session): Promise<MapSummary[]> {
  return withUser(user, (tx) =>
    tx
      .select({ id: maps.id, title: maps.title, updatedAt: maps.updatedAt })
      .from(maps)
      .orderBy(desc(maps.updatedAt))
      .limit(200),
  );
}

/** Mapa com seus galhos, ou null se não existe ou é de outra pessoa. */
export function getMap(
  user: Session,
  id: string,
): Promise<{ id: string; title: string; branches: Branch[] } | null> {
  return withUser(user, async (tx) => {
    const [map] = await tx
      .select({ id: maps.id, title: maps.title })
      .from(maps)
      .where(eq(maps.id, id));
    if (!map) return null;

    const branches = await tx
      .select({
        id: nodes.id,
        parentId: nodes.parentId,
        title: nodes.title,
        summary: nodes.summary,
        position: nodes.position,
        status: nodes.status,
        reviewAt: nodes.reviewAt,
      })
      .from(nodes)
      .where(eq(nodes.mapId, id))
      .orderBy(asc(nodes.depth), asc(nodes.position));
    return { ...map, branches };
  });
}

/** Cria o mapa só com a raiz. Quem aprofunda a raiz é a tela do mapa. */
export function createMap(
  user: Session,
  topic: string,
): Promise<{ id: string } | { quota: Quota }> {
  const title = topic.length > 80 ? `${topic.slice(0, 79)}…` : topic;

  return withUser(user, async (tx) => {
    const quota = await consumeQuota(tx, MAP_QUOTAS);
    if (quota) return { quota };
    const [map] = await tx
      .insert(maps)
      .values({ title, topic })
      .returning({ id: maps.id });
    await tx.insert(nodes).values({ mapId: map.id, title });
    return { id: map.id };
  });
}

export type DueBranch = {
  id: string;
  mapId: string;
  title: string;
  mapTitle: string;
  reviewAt: Date;
};

/** Galhos com a revisão vencida, do mais atrasado ao mais recente. */
export function listDue(user: Session, now: Date): Promise<DueBranch[]> {
  return withUser(user, async (tx) => {
    const rows = await tx
      .select({
        id: nodes.id,
        mapId: nodes.mapId,
        title: nodes.title,
        mapTitle: maps.title,
        reviewAt: nodes.reviewAt,
      })
      .from(nodes)
      .innerJoin(maps, eq(maps.id, nodes.mapId))
      // O dono já vem do RLS; repetir aqui faz o Postgres usar o índice.
      .where(and(eq(nodes.userId, user.sub), lte(nodes.reviewAt, now)))
      .orderBy(asc(nodes.reviewAt), asc(nodes.id))
      .limit(50);
    return rows.flatMap(({ reviewAt, ...row }) =>
      reviewAt ? [{ ...row, reviewAt }] : [],
    );
  });
}

/** Mapa, galhos e aulas para baixar, ou null se não é desta pessoa. */
export function getExport(user: Session, id: string) {
  return withUser(user, async (tx) => {
    const [map] = await tx
      .select({ title: maps.title })
      .from(maps)
      .where(eq(maps.id, id));
    if (!map) return null;

    const all = await tx
      .select({
        id: nodes.id,
        parentId: nodes.parentId,
        title: nodes.title,
        summary: nodes.summary,
        position: nodes.position,
      })
      .from(nodes)
      .where(eq(nodes.mapId, id));
    const lessons = await tx
      .select({ nodeId: nodeContents.nodeId, body: nodeContents.body })
      .from(nodeContents)
      .innerJoin(nodes, eq(nodes.id, nodeContents.nodeId))
      .where(and(eq(nodes.mapId, id), eq(nodeContents.kind, "lesson")));
    return {
      title: map.title,
      nodes: all,
      lessons: new Map(
        lessons.map((l) => [l.nodeId, LessonBody.parse(l.body).markdown]),
      ),
    };
  });
}
