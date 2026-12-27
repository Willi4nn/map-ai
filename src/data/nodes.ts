import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { type Session, type Tx, withUser } from "@/db/client";
import { maps, nodeContents, nodeMessages, nodes } from "@/db/schema";
import { type Branch, outline } from "@/lib/branch";
import { afterQuiz, grade, type Study } from "@/lib/review";
import { AnswerKey, LessonBody, PublicQuiz } from "./content-body";
import { AI_QUOTAS, consumeQuota } from "./quota";

const LIMITS = { branches: 300, depth: 12 };
export type NewNode = typeof nodes.$inferInsert;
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

// Quem grava mexe primeiro no mapa e só depois nos galhos: a mesma ordem em todo
// lugar evita que duas gravações travem uma à outra.

/** Marca o uso do mapa e o trava até o fim da transação. */
async function touchMap(tx: Tx, mapId: string): Promise<boolean> {
  const rows = await tx
    .update(maps)
    .set({ updatedAt: sql`now()` })
    .where(eq(maps.id, mapId))
    .returning({ id: maps.id });
  return rows.length > 0;
}

const touchMapOf = (tx: Tx, nodeId: string) =>
  tx
    .update(maps)
    .set({ updatedAt: sql`now()` })
    .where(
      inArray(
        maps.id,
        tx.select({ id: nodes.mapId }).from(nodes).where(eq(nodes.id, nodeId)),
      ),
    );

/** Posição depois do último filho de `parentId`. */
const positionAfter = (
  all: { parentId: string | null; position: number }[],
  parentId: string | null | undefined,
) =>
  Math.max(
    -1,
    ...all.filter((n) => n.parentId === parentId).map((n) => n.position),
  ) + 1;

/** Desconta a cota e lê onde o galho está no mapa. */
async function begin(tx: Tx, nodeId: string) {
  const quota = await consumeQuota(tx, AI_QUOTAS);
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
      room: LIMITS.branches - total,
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
    const quota = await consumeQuota(tx, AI_QUOTAS);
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
    if (!(await touchMap(tx, mapId))) return null;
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

    const [branch] = await tx
      .insert(nodes)
      .values({
        mapId,
        parentId: root.id,
        depth: 1,
        position: positionAfter(all, root.id),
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

/**
 * Grava os subgalhos de um galho. Limite e posição são conferidos de novo: outra
 * aba pode ter gravado durante a geração. Falso quando não cabem mais.
 */
export function saveBranches(
  user: Session,
  mapId: string,
  rows: NewNode[],
): Promise<boolean> {
  return withUser(user, async (tx) => {
    if (!(await touchMap(tx, mapId))) return false;
    const all = await tx
      .select({ parentId: nodes.parentId, position: nodes.position })
      .from(nodes)
      .where(eq(nodes.mapId, mapId));
    if (all.length + rows.length > LIMITS.branches) return false;
    const first = positionAfter(all, rows[0]?.parentId);
    await tx
      .insert(nodes)
      .values(rows.map((row, i) => ({ ...row, position: first + i })));
    return true;
  });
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
    await touchMapOf(tx, nodeId);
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
) =>
  withUser(user, async (tx) => {
    await touchMapOf(tx, nodeId);
    await saveContent(tx, nodeId, "quiz", { questions });
  });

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
    await touchMapOf(tx, nodeId);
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
  return withUser(user, async (tx) => {
    await touchMapOf(tx, nodeId);
    await tx.insert(nodeMessages).values([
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
    ]);
  });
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
