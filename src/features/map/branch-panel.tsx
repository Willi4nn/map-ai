"use client";

import {
  ArrowRightIcon,
  DownloadSimpleIcon,
  SparkleIcon,
  StopIcon,
  TreeStructureIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Content, QuizResult } from "@/data/nodes";
import type { Branch } from "@/lib/branch";
import { reviewText } from "@/lib/review";
import { Markdown } from "./markdown";
import { QuizForm } from "./quiz-form";
import { Suggestions } from "./suggestions";
import { type Progress, STATUS } from "./tree";
import type { ContentDraft } from "./use-content";
import type { Coverage } from "./use-coverage";

export type PanelTab = "aula" | "perguntas" | "quiz" | "falta";

type Props = {
  mapId: string;
  branch: Branch;
  progress?: Progress;
  coverage: Coverage;
  /** null enquanto carrega. */
  content: Content | "error" | null;
  /** O que está chegando agora, ainda sem gravar. */
  draft: ContentDraft | null;
  onReload: () => void;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  working: "expand" | "lesson" | "quiz" | "question" | "coverage" | null;
  disabled: boolean;
  onExpand: () => void;
  onLesson: () => void;
  onQuiz: () => void;
  onGraded: (study: QuizResult["study"]) => void;
  onCoverage: () => void;
  onNext: (() => void) | null;
  onStop: () => void;
  onWholeMap: (() => void) | null;
  /** No celular, o campo de perguntas fica dentro da gaveta. */
  composer?: React.ReactNode;
};

function Start({
  title,
  description,
  action,
  busy,
  disabled,
  onStart,
}: {
  title: string;
  description: string;
  action: string;
  busy: boolean;
  disabled: boolean;
  onStart: () => void;
}) {
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button disabled={disabled} onClick={onStart}>
          {busy ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <SparkleIcon data-icon="inline-start" aria-hidden />
          )}
          {action}
        </Button>
      </EmptyContent>
    </Empty>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-3">
      <span className="sr-only">Carregando…</span>
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  );
}

function LoadError({ onReload }: { onReload: () => void }) {
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyTitle>Não consegui abrir este conteúdo</EmptyTitle>
        <EmptyDescription>
          Ele continua salvo. Confira a conexão e tente de novo.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" onClick={onReload}>
          Tentar de novo
        </Button>
      </EmptyContent>
    </Empty>
  );
}

const ROLE = "font-medium text-muted-foreground text-sm";

export function BranchPanel({
  mapId,
  branch,
  progress,
  coverage,
  content,
  draft,
  onReload,
  tab,
  onTab,
  working,
  disabled,
  onExpand,
  onLesson,
  onQuiz,
  onGraded,
  onCoverage,
  onNext,
  onStop,
  onWholeMap,
  composer,
}: Props) {
  const [staleQuiz, setStaleQuiz] = useState<string | null>(null);
  const isRoot = branch.parentId === null;
  const subject = isRoot ? "do mapa inteiro" : "deste galho";
  const saved = content === "error" ? null : content;
  const lesson = (draft?.kind === "lesson" && draft.text) || saved?.lesson;
  const quiz =
    draft?.kind === "quiz" && draft.questions.length > 0
      ? draft.questions
      : saved?.quiz;
  const messages = saved?.messages ?? [];
  const asking = draft?.kind === "question" ? draft : null;
  const waiting =
    content === "error" ? <LoadError onReload={onReload} /> : <Loading />;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-col gap-3 p-4 pb-3">
        <div className="min-w-0 pr-8">
          <p className="text-muted-foreground text-sm">
            {isRoot ? "Mapa inteiro" : "Galho"}
          </p>
          <h2 className="wrap-break-word font-semibold text-lg">
            {branch.title}
          </h2>
          {branch.summary ? (
            <p className="text-muted-foreground text-sm">{branch.summary}</p>
          ) : null}
          <p className="pt-1 text-sm">
            <span className="capitalize">{STATUS[branch.status]}</span>
            {branch.reviewAt
              ? ` · ${reviewText(branch.reviewAt, new Date())}`
              : null}
            {progress?.total
              ? ` · ${progress.mastered} de ${progress.total} subgalhos dominados`
              : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {working === "expand" ? (
            <Button variant="outline" onClick={onStop}>
              <StopIcon data-icon="inline-start" weight="fill" aria-hidden />
              Parar
            </Button>
          ) : (
            <Button variant="outline" disabled={disabled} onClick={onExpand}>
              <TreeStructureIcon data-icon="inline-start" aria-hidden />
              Aprofundar
            </Button>
          )}
          {onNext ? (
            <Button variant="outline" onClick={onNext}>
              Próximo galho
              <ArrowRightIcon data-icon="inline-end" aria-hidden />
            </Button>
          ) : null}
          {isRoot ? (
            <Button
              variant="ghost"
              nativeButton={false}
              // biome-ignore lint/a11y/useAnchorContent: o texto vem do Button
              render={<a href={`/m/${mapId}/export`} download />}
            >
              <DownloadSimpleIcon data-icon="inline-start" aria-hidden />
              Exportar
            </Button>
          ) : null}
          {onWholeMap ? (
            <Button variant="ghost" onClick={onWholeMap}>
              Ver mapa inteiro
            </Button>
          ) : null}
        </div>
      </div>

      <Tabs
        value={tab === "falta" && !isRoot ? "aula" : tab}
        onValueChange={(value) => onTab(value as PanelTab)}
        className="min-h-0 flex-1"
      >
        <TabsList variant="line" className="mx-4">
          <TabsTrigger value="aula">Aula</TabsTrigger>
          <TabsTrigger value="perguntas">Perguntas</TabsTrigger>
          <TabsTrigger value="quiz">Quiz</TabsTrigger>
          {isRoot ? <TabsTrigger value="falta">O que falta</TabsTrigger> : null}
        </TabsList>

        <TabsContent
          value="aula"
          className="min-h-0 overflow-y-auto overscroll-contain p-4"
        >
          {lesson ? (
            <article aria-busy={working === "lesson"}>
              <p className="sticky -top-4 z-10 -mt-4 bg-background py-3 text-muted-foreground text-sm">
                A IA pode errar. Confira o que for importante.
              </p>
              <Markdown streaming={working === "lesson"}>{lesson}</Markdown>
            </article>
          ) : !saved ? (
            waiting
          ) : (
            <Start
              title={`Ainda não há aula ${subject}`}
              description="A aula explica o assunto do começo, com exemplos."
              action="Gerar aula"
              busy={working === "lesson"}
              disabled={disabled}
              onStart={onLesson}
            />
          )}
        </TabsContent>

        <TabsContent value="perguntas" className="flex min-h-0 flex-col">
          <div
            role="log"
            aria-label={`Perguntas ${subject}`}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4"
          >
            {messages.length > 0 || asking ? (
              <ol className="flex flex-col gap-5 wrap-break-word text-base leading-7">
                {messages.map(({ id, role, content }) => (
                  <li key={id}>
                    <p className={ROLE}>
                      {role === "user" ? "Você" : "Resposta"}
                    </p>
                    {role === "user" ? (
                      <p className="whitespace-pre-wrap">{content}</p>
                    ) : (
                      <Markdown>{content}</Markdown>
                    )}
                  </li>
                ))}
                {asking ? (
                  <li>
                    <p className={ROLE}>Você</p>
                    <p className="whitespace-pre-wrap">{asking.question}</p>
                  </li>
                ) : null}
                {asking?.text ? (
                  <li aria-busy>
                    <p className={ROLE}>Resposta</p>
                    <Markdown streaming>{asking.text}</Markdown>
                  </li>
                ) : null}
              </ol>
            ) : !saved ? (
              waiting
            ) : (
              <Empty className="h-full">
                <EmptyHeader>
                  <EmptyTitle>Ficou com dúvida?</EmptyTitle>
                  <EmptyDescription>
                    Escreva no campo de mensagem. A resposta fala {subject}.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
            {asking && !asking.text ? (
              <p className="flex items-center gap-2 pt-4 text-muted-foreground text-sm">
                <Spinner /> Respondendo…
              </p>
            ) : null}
          </div>
          {composer ? <div className="shrink-0 p-3">{composer}</div> : null}
        </TabsContent>

        <TabsContent
          value="quiz"
          className="min-h-0 overflow-y-auto overscroll-contain p-4"
        >
          {staleQuiz === branch.id ? (
            <p role="alert" className="pb-4 text-destructive text-sm">
              Este quiz mudou em outra aba. Carreguei o novo.
            </p>
          ) : null}
          {quiz ? (
            <QuizForm
              key={`${branch.id} ${quiz[0].question}`}
              nodeId={branch.id}
              quiz={quiz}
              writing={working === "quiz"}
              disabled={disabled}
              onGraded={(study) => {
                setStaleQuiz(null);
                onGraded(study);
              }}
              onStale={() => {
                setStaleQuiz(branch.id);
                onReload();
              }}
              onNewQuiz={() => {
                setStaleQuiz(null);
                onQuiz();
              }}
            />
          ) : !saved ? (
            waiting
          ) : !saved.lesson ? (
            <Start
              title="O quiz sai da aula"
              description="Gere a aula primeiro. As perguntas são sobre ela."
              action="Gerar aula"
              busy={working === "lesson"}
              disabled={disabled}
              onStart={onLesson}
            />
          ) : (
            <Start
              title={`Ainda não há quiz ${subject}`}
              description="Responda para descobrir o que já ficou e o que falta."
              action="Gerar quiz"
              busy={working === "quiz"}
              disabled={disabled}
              onStart={onQuiz}
            />
          )}
        </TabsContent>

        {isRoot ? (
          <TabsContent
            value="falta"
            className="min-h-0 overflow-y-auto overscroll-contain p-4"
          >
            {coverage.suggestions.length > 0 ? (
              <Suggestions coverage={coverage} />
            ) : (
              <Start
                title={
                  coverage.checked
                    ? "Nenhuma sugestão pendente"
                    : "O que falta neste mapa?"
                }
                description={
                  coverage.checked
                    ? "O mapa cobre o assunto, ou você já respondeu a todas as sugestões."
                    : "A IA compara os títulos com um curso completo e sugere galhos. Você escolhe quais entram."
                }
                action={coverage.checked ? "Conferir de novo" : "Conferir"}
                busy={working === "coverage"}
                disabled={disabled}
                onStart={onCoverage}
              />
            )}
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}
