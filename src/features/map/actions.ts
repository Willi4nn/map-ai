"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createMap } from "@/data/maps";
import {
  addMainBranch,
  type Content,
  getContent,
  gradeQuiz,
  type QuizResult,
} from "@/data/nodes";
import { requireUser } from "@/lib/auth";
import type { Branch } from "./branch-node";

const topicSchema = z.string().trim().min(2).max(500);

/** Devolve false se não deu certo; se deu, leva para o mapa novo. */
export async function startMap(topic: string): Promise<false> {
  const user = await requireUser();
  const parsed = topicSchema.safeParse(topic);
  if (!parsed.success) return false;

  let id: string;
  try {
    id = await createMap(user, parsed.data);
  } catch (error) {
    console.error("map.create", error instanceof Error ? error.name : "erro");
    return false;
  }
  revalidatePath("/", "layout");
  redirect(`/m/${id}?novo=1`); // a tela do mapa aprofunda a raiz
}

/** Aula, quiz sem gabarito e perguntas de um galho. */
export async function loadContent(nodeId: string): Promise<Content | null> {
  const user = await requireUser();
  const id = z.uuid().safeParse(nodeId);
  if (!id.success) return null;
  try {
    return await getContent(user, id.data);
  } catch (error) {
    console.error("content.load", error instanceof Error ? error.name : "erro");
    return null;
  }
}

const answersSchema = z.array(z.string().max(200)).min(1).max(5);

/** Corrige no servidor. Devolve só certo ou errado, nunca a opção certa. */
export async function submitQuiz(
  nodeId: string,
  answers: string[],
): Promise<QuizResult | "stale" | null> {
  const user = await requireUser();
  const id = z.uuid().safeParse(nodeId);
  const chosen = answersSchema.safeParse(answers);
  if (!id.success || !chosen.success) return null;
  try {
    return await gradeQuiz(user, id.data, chosen.data, new Date());
  } catch (error) {
    console.error("quiz.grade", error instanceof Error ? error.name : "erro");
    return null;
  }
}

const suggestionSchema = z.object({
  title: z.string().trim().min(1).max(80),
  summary: z.string().trim().max(300),
});

/** Grava uma sugestão que a pessoa aceitou. */
export async function acceptSuggestion(
  mapId: string,
  suggestion: { title: string; summary: string },
): Promise<Branch | "limit" | null> {
  const user = await requireUser();
  const id = z.uuid().safeParse(mapId);
  const parsed = suggestionSchema.safeParse(suggestion);
  if (!id.success || !parsed.success) return null;
  try {
    return await addMainBranch(user, id.data, parsed.data);
  } catch (error) {
    console.error(
      "coverage.accept",
      error instanceof Error ? error.name : "erro",
    );
    return null;
  }
}
