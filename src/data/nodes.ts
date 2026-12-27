import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { type Session, type Tx, withUser } from "@/db/client";
import { maps, nodeContents, nodeMessages, nodes } from "@/db/schema";
import type { Branch } from "@/features/map/branch-node";
import { outline } from "@/features/map/tree";
import { afterQuiz, grade, type Study } from "@/lib/review";
import { AnswerKey, LessonBody, PublicQuiz } from "./content-body";

const LIMITS = { branches: 300, depth: 12 };
const QUOTAS = [
  { scope: "minute", bucket: "ai:minuto", max: 10, window: "1 minute" },
  { scope: "day", bucket: "ai:dia", max: 200, window: "1 day" },
] as const;

export type NewNode = typeof nodes.$inferInsert;
export type Quota = {
  scope: "minute" | "day";
  limit: number;
  resetsAt: string;
};
export type QuizQuestion = { question: string; options: string[] };
export type QuizItem = QuizQuestion & { answer: number };
export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
};
/** O que o painel mostra. O gabarito do quiz fica de fora. */
export type Content = {
  lesson: string | null;
  quiz: QuizQuestion[] | null;
  messages: Message[];
};

/** Desconta um uso de cada janela. Devolve a janela que acabou, ou null. */
async function consumeQuota(tx: Tx): Promise<Quota | null> {
  for (const { scope, bucket, max, window } of QUOTAS) {
    const { rows } = await tx.execute<{ ok: boolean; resets: number }>(sql`
      select private.consume_quota(${bucket}, ${max}::integer, ${window}::interval) as ok,
             extract(epoch from ${window}::interval + date_bin(${window}::interval, now(),
               timestamptz '2000-01-01 00:00:00+00'))::integer as resets`);
    const row = rows[0];
    if (!row?.ok) {
      const resetsAt = new Date((row?.resets ?? 0) * 1000).toISOString();
      return { scope, limit: max, resetsAt };
    }
  }
  return null;
}

/** Desconta a cota e lê onde o galho está no mapa. */
async function begin(tx: Tx, nodeId: string) {
  const quota = await consumeQuota(tx);
  if (quota) return { status: "quota", quota } as const;

  const [node] = await tx.select().from(nodes).where(eq(nodes.id, nodeId));
  if (!node) return { status: "not_found" } as const;

  const [map] = await tx
    .select({ topic: maps.topic })
    .from(maps)
    .where(eq(maps.id, node.mapId));
  const all = await tx
    .select({ id: nodes.id, parentId: nodes.parentId, title: nodes.title })
    .from(nodes)
    .where(eq(nodes.mapId, node.mapId))
    .orderBy(asc(nodes.position));

  const byId = new Map(all.map((n) => [n.id, n]));
  const path: string[] = [];
  for (
    let cur = byId.get(node.id);
    cur;
    cur = cur.parentId ? byId.get(cur.parentId) : undefined
  ) {
    // O título da raiz é cortado em 80 letras; a IA recebe o tema inteiro.
    path.unshift(cur.parentId ? cur.title : (map?.topic ?? cur.title));
  }

  const titlesUnder = (parentId: string) =>
    all
      .filter((n) => n.parentId === parentId && n.id !== node.id)
      .map((n) => n.title);

  return {
    status: "ok",
    node,
    total: all.length,
    path,
    siblings: node.parentId ? titlesUnder(node.parentId) : [],
    children: titlesUnder(node.id),
  } as const;
}

async function readLesson(tx: Tx, nodeId: string): Promise<string | null> {
  const [row] = await tx
    .select({ body: nodeContents.body })
    .from(nodeContents)
    .where(
      and(eq(nodeContents.nodeId, nodeId), eq(nodeContents.kind, "lesson")),
    );
  return row ? LessonBody.parse(row.body).markdown : null;
}

/** Desconta a cota e lê o contexto do galho em uma transação curta. */
export function startExpansion(user: Session, nodeId: string) {
  return withUser(user, async (tx) => {
    const start = await begin(tx, nodeId);
    if (start.status !== "ok") return start;
    const { node, total, path, siblings, children } = start;
    if (total >= LIMITS.branches || node.depth >= LIMITS.depth)
      return { status: "limit" } as const;
    return {
      status: "ok",
      node,
      context: { path, siblings, children },
    } as const;
  });
}

export function startLesson(user: Session, nodeId: string) {
  return withUser(user, async (tx) => {
    const start = await begin(tx, nodeId);
    if (start.status !== "ok") return start;
    const { node, path, siblings } = start;
    return {
      status: "ok",
      context: { path, siblings, summary: node.summary },
    } as const;
  });
}

export function startQuestion(user: Session, nodeId: string) {
  return withUser(user, async (tx) => {
    const start = await begin(tx, nodeId);
    if (start.status !== "ok") return start;
    const recent = await tx
      .select({ role: nodeMessages.role, content: nodeMessages.content })
      .from(nodeMessages)
      .where(eq(nodeMessages.nodeId, nodeId))
      .orderBy(desc(nodeMessages.createdAt))
      .limit(10);
    return {
      status: "ok",
      context: {
        path: start.path,
        lesson: await readLesson(tx, nodeId),
        history: recent.reverse(),
      },
    } as const;
  });
}

export function startQuiz(user: Session, nodeId: string) {
  return withUser(user, async (tx) => {
    const start = await begin(tx, nodeId);
    if (start.status !== "ok") return start;
    const lesson = await readLesson(tx, nodeId);
    if (!lesson) return { status: "no_lesson" } as const;
    return { status: "ok", context: { lesson } } as const;
  });
}

/** Desconta a cota e lê só os títulos do mapa. */
export function startCoverage(user: Session, mapId: string) {
  return withUser(user, async (tx) => {
    const quota = await consumeQuota(tx);
    if (quota) return { status: "quota", quota } as const;

    const all = await tx
      .select({
        id: nodes.id,
        parentId: nodes.parentId,
        title: nodes.title,
        position: nodes.position,
      })
      .from(nodes)
      .where(eq(nodes.mapId, mapId));
    if (all.length === 0) return { status: "not_found" } as const;
    if (all.length >= LIMITS.branches) return { status: "limit" } as const;
    const titles = outline(all).map(({ node, depth }) => ({
      level: depth,
      title: node.title,
    }));
    return { status: "ok", context: { titles } } as const;
  });
}

/** Põe uma sugestão aceita como galho principal, depois dos que já existem. */
export function addMainBranch(
  user: Session,
  mapId: string,
  { title, summary }: { title: string; summary: string },
): Promise<Branch | "limit" | null> {
  return withUser(user, async (tx) => {
    const all = await tx
      .select({
        id: nodes.id,
        parentId: nodes.parentId,
        position: nodes.position,
      })
      .from(nodes)
      .where(eq(nodes.mapId, mapId));
    const root = all.find((n) => n.parentId === null);
    if (!root) return null;
    if (all.length >= LIMITS.branches) return "limit";

    const last = Math.max(
      -1,
      ...all.filter((n) => n.parentId === root.id).map((n) => n.position),
    );
    const [branch] = await tx
      .insert(nodes)
      .values({
        mapId,
        parentId: root.id,
        depth: 1,
        position: last + 1,
        title,
        summary,
      })
      .returning({
        id: nodes.id,
        parentId: nodes.parentId,
        title: nodes.title,
        summary: nodes.summary,
        position: nodes.position,
        status: nodes.status,
        reviewAt: nodes.reviewAt,
      });
    return branch;
  });
}

export function saveBranches(user: Session, rows: NewNode[]) {
  return withUser(user, (tx) => tx.insert(nodes).values(rows));
}

function saveContent(
  tx: Tx,
  nodeId: string,
  kind: "lesson" | "quiz",
  body: object,
) {
  return (
    tx
      .insert(nodeContents)
      .values({ nodeId, kind, body })
      // Duas abas geraram ao mesmo tempo: fica a última.
      .onConflictDoUpdate({
        target: [nodeContents.nodeId, nodeContents.kind],
        set: { body },
      })
  );
}

/** Grava a aula. Quem gera a aula já está com ela aberta: começou a aprender. */
export function saveLesson(user: Session, nodeId: string, markdown: string) {
  return withUser(user, async (tx) => {
    await saveContent(tx, nodeId, "lesson", { markdown });
    await tx
      .update(nodes)
      .set({ status: "learning" })
      .where(and(eq(nodes.id, nodeId), eq(nodes.status, "new")));
  });
}

export const saveQuiz = (
  user: Session,
  nodeId: string,
  questions: QuizItem[],
) => withUser(user, (tx) => saveContent(tx, nodeId, "quiz", { questions }));

export type QuizResult = {
  /** Certo ou errado, na ordem das questões. A opção certa não vai junto. */
  results: boolean[];
  study: Pick<Study, "status" | "reviewAt">;
};

/** Corrige o quiz e agenda a revisão. "stale": o quiz mudou em outra aba. */
export function gradeQuiz(
  user: Session,
  nodeId: string,
  chosen: string[],
  now: Date,
): Promise<QuizResult | "stale" | null> {
  return withUser(user, async (tx) => {
    // Trava o galho: dois envios juntos não podem pular um intervalo.
    const [node] = await tx
      .select({ reviewStep: nodes.reviewStep, reviewAt: nodes.reviewAt })
      .from(nodes)
      .where(eq(nodes.id, nodeId))
      .for("update");
    const [row] = await tx
      .select({ body: nodeContents.body })
      .from(nodeContents)
      .where(
        and(eq(nodeContents.nodeId, nodeId), eq(nodeContents.kind, "quiz")),
      );
    if (!node || !row) return null;

    const { questions } = AnswerKey.parse(row.body);
    if (
      chosen.length !== questions.length ||
      questions.some((q, i) => !q.options.includes(chosen[i]))
    )
      return "stale";

    const results = grade(questions, chosen);
    const study = afterQuiz(node, results.filter(Boolean).length, now);
    await tx.update(nodes).set(study).where(eq(nodes.id, nodeId));
    return {
      results,
      study: { status: study.status, reviewAt: study.reviewAt },
    };
  });
}

/** Pergunta e resposta entram juntas: uma sem a outra não faz sentido. */
export function saveAnswer(
  user: Session,
  nodeId: string,
  question: { content: string; askedAt: Date },
  answer: string,
) {
  // Datas próprias: na mesma transação, o now() do banco empataria as duas.
  const answeredAt = new Date(
    Math.max(Date.now(), question.askedAt.getTime() + 1),
  );
  return withUser(user, (tx) =>
    tx.insert(nodeMessages).values([
      {
        nodeId,
        role: "user",
        content: question.content,
        createdAt: question.askedAt,
      },
      {
        nodeId,
        role: "assistant",
        content: answer,
        createdAt: answeredAt,
      },
    ]),
  );
}

/** Aula, quiz sem gabarito e as últimas mensagens do galho. */
export function getContent(user: Session, nodeId: string): Promise<Content> {
  return withUser(user, async (tx) => {
    const [quiz] = await tx
      .select({ body: nodeContents.body })
      .from(nodeContents)
      .where(
        and(eq(nodeContents.nodeId, nodeId), eq(nodeContents.kind, "quiz")),
      );
    const messages = await tx
      .select({
        id: nodeMessages.id,
        role: nodeMessages.role,
        content: nodeMessages.content,
      })
      .from(nodeMessages)
      .where(eq(nodeMessages.nodeId, nodeId))
      .orderBy(desc(nodeMessages.createdAt))
      .limit(100);
    return {
      lesson: await readLesson(tx, nodeId),
      quiz: quiz ? PublicQuiz.parse(quiz.body).questions : null,
      messages: messages.reverse(),
    };
  });
}
