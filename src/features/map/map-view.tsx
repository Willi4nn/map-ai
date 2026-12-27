"use client";

import {
  ListIcon,
  SidebarSimpleIcon,
  TreeStructureIcon,
} from "@phosphor-icons/react";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { TopBar } from "@/features/shell/top-bar";
import { useMediaQuery } from "@/hooks/use-media-query";
import type { Branch } from "./branch-node";
import { BranchPanel, type PanelTab } from "./branch-panel";
import { Composer } from "./composer";
import { MapCanvas } from "./map-canvas";
import { MapList } from "./map-list";
import { type Status, StatusNotice, useOnline } from "./status";
import { nextBranch, progressOf } from "./tree";
import { type ContentKind, useContent } from "./use-content";
import { useCoverage } from "./use-coverage";
import { useExpand } from "./use-expand";

type Props = {
  /** Identifica esta montagem da página no servidor. */
  copy: string;
  map: { id: string; title: string; branches: Branch[] };
  forced: Status | null;
};

const JOB_TEXT = {
  expand: "Gerando galhos…",
  lesson: "Escrevendo a aula…",
  quiz: "Montando o quiz…",
  question: "Respondendo…",
  coverage: "Procurando o que falta…",
};

type Job = {
  id: string;
  kind: "expand" | "coverage" | ContentKind;
  question?: string;
};

/** Muda a URL sem ir ao servidor, para o link abrir na mesma vista. */
function setParam(name: string, value: string | null) {
  const url = new URL(window.location.href);
  if (value === null) url.searchParams.delete(name);
  else url.searchParams.set(name, value);
  window.history.replaceState(null, "", url);
}

export function MapView({ copy, map, forced }: Props) {
  const params = useSearchParams();
  const wide = useMediaQuery("(min-width: 1024px)");
  const phone = useMediaQuery("(max-width: 767px)");
  const online = useOnline();
  const growth = useExpand(map.branches, copy);
  const content = useContent(({ id, kind }) => {
    const branch = growth.saved.find((b) => b.id === id);
    // O servidor já marcou ao gravar a aula; aqui é só a tela.
    if (kind === "lesson" && branch?.status === "new")
      growth.update(id, { status: "learning" });
  });
  const coverage = useCoverage(map.id, growth.add);
  const [job, setJob] = useState<Job | null>(null);
  const [tab, setTab] = useState<PanelTab>(
    params.get("aba") === "quiz" ? "quiz" : "aula",
  );
  const [drawer, setDrawer] = useState(params.has("aba"));
  const main = useRef<HTMLDivElement>(null);

  const branches = [...growth.saved, ...growth.draft];
  const pending = new Set(growth.draft.map((b) => b.id));
  const progress = progressOf(growth.saved);
  const root = branches.find((b) => b.parentId === null);
  const selected = branches.find((b) => b.id === params.get("galho")) ?? null;
  const subject = selected ?? root;

  const run = (next: Job) => {
    if (!navigator.onLine) return;
    setJob(next);
    if (next.kind === "expand") growth.expand(next.id);
    else if (next.kind === "coverage") coverage.check();
    else content.generate({ ...next, kind: next.kind });
  };

  // Mapa recém-criado: já chega gerando os primeiros galhos.
  const growNewMap = useEffectEvent(() => {
    if (!new URLSearchParams(window.location.search).has("novo")) return;
    setParam("novo", null);
    if (root && branches.length === 1) run({ id: root.id, kind: "expand" });
  });
  useEffect(() => growNewMap(), []);

  const showing = subject && !pending.has(subject.id) ? subject.id : null;
  const loadOnce = useEffectEvent((id: string) => {
    if (!content.contents[id]) content.load(id);
  });
  useEffect(() => {
    if (showing) loadOnce(showing);
  }, [showing]);

  const active =
    job?.kind === "expand"
      ? growth
      : job?.kind === "coverage"
        ? coverage
        : content;
  const { state, quota } = active;
  // A cota voltou: libera os botões sem precisar recarregar.
  const unblock = useEffectEvent(() => active.reset());
  useEffect(() => {
    if (state !== "quota" || !quota) return;
    const wait = Date.parse(quota.resetsAt) - Date.now();
    const timer = setTimeout(() => unblock(), Math.max(wait, 0) + 500);
    return () => clearTimeout(timer);
  }, [state, quota]);

  if (!root || !subject) return null;

  const view = params.get("vista") ?? (phone ? "lista" : "mapa");
  const isList = view === "lista";
  const status: Status =
    forced ??
    (!online ? "offline" : state === "loading" ? "generating" : state);
  const generating = status === "generating";
  const blocked = ["generating", "quota", "offline"].includes(status);
  const isWhole = subject.id === root.id;
  const next = nextBranch(growth.saved, subject.id);

  const select = (id: string) => {
    setParam("galho", id);
    setDrawer(true);
  };
  const ask = (text: string) => {
    setTab("perguntas");
    setDrawer(true);
    run({ id: subject.id, kind: "question", question: text });
  };

  const composer = (
    <Composer
      key={subject.id}
      label={isWhole ? "Pergunta sobre o mapa" : "Pergunta sobre o galho"}
      placeholder={
        isWhole
          ? "Pergunte sobre o mapa inteiro…"
          : "Pergunte sobre este galho…"
      }
      onSubmit={ask}
      generating={generating}
      onStop={active.stop}
      disabled={blocked && !generating}
    />
  );

  const panel = (
    <BranchPanel
      mapId={map.id}
      branch={subject}
      progress={progress.get(subject.id)}
      coverage={coverage}
      content={content.contents[subject.id] ?? null}
      draft={content.draft?.id === subject.id ? content.draft : null}
      onReload={() => content.load(subject.id)}
      tab={tab}
      onTab={setTab}
      working={state === "loading" && job?.id === subject.id ? job.kind : null}
      disabled={blocked || pending.has(subject.id)}
      onExpand={() => run({ id: subject.id, kind: "expand" })}
      onLesson={() => {
        setTab("aula");
        run({ id: subject.id, kind: "lesson" });
      }}
      onQuiz={() => run({ id: subject.id, kind: "quiz" })}
      onGraded={(study) => growth.update(subject.id, study)}
      onCoverage={() => run({ id: root.id, kind: "coverage" })}
      onNext={
        next &&
        (() => {
          select(next.id);
          setTab("aula");
        })
      }
      onStop={active.stop}
      onWholeMap={isWhole ? null : () => setParam("galho", null)}
      composer={wide ? undefined : composer}
    />
  );

  const props = {
    branches,
    pending,
    progress,
    selectedId: selected?.id ?? null,
    onSelect: select,
  };
  const center = (
    <div ref={main} className="flex h-full min-w-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {wide === null ? (
          <Skeleton className="m-4 h-40" />
        ) : isList ? (
          <MapList {...props} />
        ) : (
          <MapCanvas {...props} />
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-3xl">
          <output className="block text-center text-muted-foreground text-sm">
            {generating ? (job ? JOB_TEXT[job.kind] : JOB_TEXT.expand) : null}
          </output>
          <StatusNotice
            status={status}
            what={job?.kind ?? "expand"}
            quota={quota}
            onRetry={() => run(job ?? { id: root.id, kind: "expand" })}
          />
        </div>
        {composer}
      </div>
    </div>
  );

  // Fechou a gaveta: o foco volta para o galho de onde ela saiu.
  const returnFocus = () =>
    main.current?.querySelector<HTMLElement>(
      `[data-id="${CSS.escape(subject.id)}"], [data-branch="${CSS.escape(subject.id)}"]`,
    ) ?? true;

  return (
    <>
      <TopBar>
        <h1 className="min-w-0 flex-1 truncate px-1 font-medium text-sm">
          {map.title}
        </h1>
        <Button
          variant="ghost"
          aria-label={isList ? "Ver como mapa" : "Ver como lista"}
          onClick={() => setParam("vista", isList ? "mapa" : "lista")}
        >
          {isList ? (
            <TreeStructureIcon data-icon="inline-start" aria-hidden />
          ) : (
            <ListIcon data-icon="inline-start" aria-hidden />
          )}
          <span className="max-sm:hidden">
            {isList ? "Ver como mapa" : "Ver como lista"}
          </span>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Abrir painel"
          onClick={() => setDrawer(true)}
        >
          <SidebarSimpleIcon mirrored aria-hidden />
        </Button>
      </TopBar>
      <div className="min-h-0 flex-1">
        {wide ? (
          <ResizablePanelGroup>
            <ResizablePanel minSize="320px">{center}</ResizablePanel>
            <ResizableHandle withHandle aria-label="Largura do painel" />
            <ResizablePanel
              defaultSize="420px"
              minSize="320px"
              maxSize="640px"
              groupResizeBehavior="preserve-pixel-size"
            >
              <aside aria-label="Painel do galho" className="h-full">
                {panel}
              </aside>
            </ResizablePanel>
          </ResizablePanelGroup>
        ) : (
          <>
            {center}
            <Sheet open={drawer && wide === false} onOpenChange={setDrawer}>
              <SheetContent
                className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[420px]"
                finalFocus={returnFocus}
              >
                <SheetTitle className="sr-only">Painel do galho</SheetTitle>
                <SheetDescription className="sr-only">
                  Aula, perguntas e quiz de {subject.title}.
                </SheetDescription>
                {panel}
              </SheetContent>
            </Sheet>
          </>
        )}
      </div>
    </>
  );
}
