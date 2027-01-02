"use client";

import Link from "next/link";
import { ArrowArcLeft, ArrowArcRight, ArrowLeft, DownloadSimple, Flag, Lightning, ListMagnifyingGlass, PencilSimpleLine, ShareNetwork } from "@phosphor-icons/react/dist/ssr";
import { LogoMark } from "@/components/brand/LogoMark";
import { percent } from "@/lib/format";
import { isTyping } from "@/lib/keyboard";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import {
  PROBLEMS,
  TEMPLATES,
  type Graph,
  type Problem,
  type ProblemId,
  type TemplateId,
} from "@archie/simulator";
import { CommandBar } from "../commandbar/CommandBar";
import { MetricsPanel } from "../metrics/MetricsPanel";
import { useBoardStore } from "../store/board.store";
import { Canvas } from "./Canvas";
import { BottomSheet, type Snap } from "./BottomSheet";
import { AddMenu } from "./AddMenu";
import { OverflowMenu } from "./OverflowMenu";
import { disconnect } from "./TrafficEdge";
import { useCompactLayout } from "./useCompactLayout";
import { useFit } from "./useFit";
import { useSimulation } from "./useSimulation";
import { useSpofScan } from "./useSpofScan";
import { readInterview, type InterviewState } from "../interview/state";
import { passing, useSloChecks } from "../interview/useSloChecks";
import { copyShareLink, shareUrl } from "../share/share";
import { EXPORT_KINDS, EXPORT_LABEL, useExport } from "../export/useExport";

const ReviewPanel = dynamic(() => import("../review/ReviewPanel").then((m) => m.ReviewPanel), {
  ssr: false,
});
const EventLog = dynamic(() => import("./EventLog").then((m) => m.EventLog), { ssr: false });
const ChaosPanel = dynamic(() => import("../chaos/ChaosPanel").then((m) => m.ChaosPanel), { ssr: false });
const ChatPanel = dynamic(() => import("../chat/ChatPanel").then((m) => m.ChatPanel), { ssr: false });
// The Inspector loads with its first selection, which keeps the board's first load small.
const Inspector = dynamic(() => import("../inspector/Inspector").then((m) => m.Inspector), { ssr: false });
const Dithered404 = dynamic(() => import("@/features/notfound/Dithered404").then((m) => m.Dithered404), {
  ssr: false,
  loading: () => <div className={notFound.small} />,
});
// Interview UI loads only on interview boards (NFR-015).
const InterviewPanel = dynamic(
  () => import("../interview/InterviewPanel").then((m) => m.InterviewPanel),
  { ssr: false },
);
const ChallengePanel = dynamic(
  () => import("../challenge/ChallengePanel").then((m) => m.ChallengePanel),
  { ssr: false },
);
import notFound from "@/features/notfound/notfound.module.css";
import styles from "./board.module.css";

/** Board shortcuts (docs/05 · Keyboard). Lives inside the provider to read the selection. */
function BoardKeyboard() {
  const { getNodes, getEdges } = useReactFlow();
  const fit = useFit();
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const apply = useBoardStore((s) => s.apply);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTyping(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (!mod && (e.key === "Delete" || e.key === "Backspace")) {
        const ids = getNodes()
          .filter((n) => n.selected)
          .map((n) => n.id);
        // Selected connections go too, unless a removed node takes them with it.
        const edges = getEdges().filter((ed) => ed.selected && !ids.includes(ed.source) && !ids.includes(ed.target));
        if (ids.length === 0 && edges.length === 0) return;
        e.preventDefault();
        if (ids.length === 0 && edges.length === 1) {
          const ed = edges[0]!;
          const d = ed.data as { fromLabel?: string; toLabel?: string } | undefined;
          return disconnect(ed.source, ed.target, d?.fromLabel ?? ed.source, d?.toLabel ?? ed.target);
        }
        apply(
          [
            ...ids.map((id) => ({ type: "removeNode" as const, id })),
            ...edges.map((ed) => ({ type: "disconnect" as const, from: ed.source, to: ed.target })),
          ],
          { utterance: null, source: "inspector" },
        );
      } else if (!mod && !e.altKey && e.key.toLowerCase() === "r") {
        const { board, setReviewOpen } = useBoardStore.getState();
        if (board?.mode !== "design" || board.graph.nodes.length === 0) return;
        e.preventDefault();
        setReviewOpen(true);
      } else if (!mod && e.key.toLowerCase() === "f") {
        void fit();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [getNodes, getEdges, fit, undo, redo, apply]);

  return null;
}

function EmptyBoard() {
  const apply = useBoardStore((s) => s.apply);
  const insert = (id: TemplateId) =>
    apply(TEMPLATES[id].ops, { utterance: null, source: "template" });
  return (
    <div className={styles.empty}>
      <h2>Describe your system</h2>
      <p className={styles.muted}>
        Say it or type it: <em>“users hit a load balancer in front of three API servers and Postgres”</em>.
        Or add components one at a time with <strong>Add</strong>, or start from a template and change
        it by voice: <em>“kill Redis”</em>, <em>“five replicas of the API”</em>.
      </p>
      <div className={styles.emptyActions}>
        {(Object.keys(TEMPLATES) as TemplateId[]).map((id) => (
          <button key={id} type="button" className={styles.button} onClick={() => insert(id)}>
            Insert {TEMPLATES[id].name}
          </button>
        ))}
      </div>
    </div>
  );
}

type PanelTab = "interview" | "challenge" | "metrics" | "chat" | "inspector" | "history";

const TAB_LABEL: Record<PanelTab, string> = {
  interview: "Interview",
  challenge: "Challenge",
  metrics: "Metrics",
  chat: "Chat",
  inspector: "Inspector",
  history: "History",
};
const DESIGN_TABS: PanelTab[] = ["metrics", "inspector", "history", "chat"];
const INTERVIEW_TABS: PanelTab[] = ["interview", ...DESIGN_TABS];
const CHALLENGE_TABS: PanelTab[] = ["challenge", ...DESIGN_TABS];

function PanelTabs({
  tabs,
  tab,
  onChange,
}: {
  tabs: PanelTab[];
  tab: PanelTab;
  onChange: (t: PanelTab) => void;
}) {
  return (
    <div className={styles.tabs} role="tablist" aria-label="Side panel">
      {tabs.map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          id={`tab-${t}`}
          aria-selected={tab === t}
          aria-controls="side-panel-body"
          data-tab={t}
          className={styles.tab}
          onClick={() => onChange(t)}
        >
          {TAB_LABEL[t]}
        </button>
      ))}
    </div>
  );
}

/** True while the last user input was the keyboard (so a selection can move focus, but a click doesn't). */
function useLastInputWasKeyboard() {
  const keyboard = useRef(false);
  useEffect(() => {
    const onKey = () => (keyboard.current = true);
    const onPointer = () => (keyboard.current = false);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);
  return keyboard;
}

interface BoardProps {
  graph: Graph;
  tab: PanelTab;
  onTab: (t: PanelTab) => void;
  /** Interview mode: the problem and the board's interview state. */
  problem: Problem | null;
  interview: InterviewState | null;
  /** Set on "fix this broken system" boards. */
  challengeId: string | null;
}

/** Canvas + side panel; the simulation runs on every change. Interview boards use it even when empty. */
function SimulatedBoard({ graph, tab, onTab, problem, interview, challengeId }: BoardProps) {
  const { sim, baseline } = useSimulation(graph);
  const scan = useSpofScan(graph);
  const slo = useSloChecks(graph, problem);
  const reviewOpen = useBoardStore((s) => s.reviewOpen);
  const chaosOpen = useBoardStore((s) => s.chaosOpen);
  const setReviewOpen = useBoardStore((s) => s.setReviewOpen);
  const selection = useBoardStore((s) => s.selection);
  const events = useBoardStore((s) => s.events);
  const selected =
    selection.length === 1 ? graph.nodes.find((n) => n.id === selection[0]) : undefined;
  const heading = useRef<HTMLHeadingElement | null>(null);
  const keyboard = useLastInputWasKeyboard();

  // Selecting one component opens the Inspector (FR-016); by keyboard, focus follows it.
  const selectedId = selected?.id;
  const pendingFocus = useRef(false);
  const { compact } = useCompactLayout();
  const [snap, setSnap] = useState<Snap>("peek");
  useEffect(() => {
    if (reviewOpen || chaosOpen) setSnap((s) => (s === "peek" ? "half" : s));
  }, [reviewOpen, chaosOpen]);
  const sheetRequest = useBoardStore((s) => s.sheetRequest);
  useEffect(() => {
    if (sheetRequest > 0) setSnap("full");
  }, [sheetRequest]);
  useEffect(() => {
    if (!selectedId) return;
    setReviewOpen(false);
    onTab("inspector");
    setSnap((s) => (s === "peek" ? "half" : s));
    pendingFocus.current = keyboard.current;
  }, [selectedId, onTab, keyboard, setReviewOpen]);
  // The Inspector is lazy: on its first use it mounts after this component has rendered.
  const headingRef = useCallback((el: HTMLHeadingElement | null) => {
    heading.current = el;
    if (!el || !pendingFocus.current) return;
    pendingFocus.current = false;
    el.focus();
  }, []);
  // Runs after the Inspector has mounted (the tab switch is a separate render).
  useEffect(() => {
    if (tab !== "inspector" || !pendingFocus.current || !heading.current) return;
    pendingFocus.current = false;
    heading.current.focus();
  });

  const setWorkload = (patch: Partial<typeof graph.workload>) => {
    const { apply, notify } = useBoardStore.getState();
    const result = apply([{ type: "setWorkload", ...patch }], { utterance: null, source: "inspector" });
    if (!result.ok) notify(result.errors[0]?.message ?? "Couldn’t change the workload.", false);
  };

  const label = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;
  const body = (
    <>
      <PanelTabs
        tabs={problem ? INTERVIEW_TABS : challengeId ? CHALLENGE_TABS : DESIGN_TABS}
        tab={tab}
        onChange={(t) => {
          setReviewOpen(false);
          onTab(t);
        }}
      />
      {/* Review renders inside the tab panel, so the tabs' aria-controls always resolves. */}
      {/* Focusable because it scrolls, and Metrics has nothing else to focus. */}
      <div id="side-panel-body" role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0} className={styles.page}>
        {reviewOpen && <ReviewPanel graph={graph} problem={problem} />}
        {chaosOpen && <ChaosPanel graph={graph} />}
        {!reviewOpen && !chaosOpen && (
          <>
            {tab === "interview" && problem && interview && (
              <InterviewPanel
                graph={graph}
                problem={problem}
                interview={interview}
                checks={slo.checks}
                pending={slo.pending}
              />
            )}
            {tab === "challenge" && challengeId && <ChallengePanel id={challengeId} graph={graph} />}
            {tab === "metrics" && (
              <MetricsPanel graph={graph} sim={sim} baseline={baseline} scan={scan} onWorkload={setWorkload} />
            )}
            {tab === "inspector" &&
              (selected ? (
                <Inspector
                  ref={headingRef}
                  graph={graph}
                  sim={sim}
                  node={selected}
                  scan={scan}
                  onEscape={() =>
                    document
                      .querySelector<HTMLElement>(
                        `.react-flow__node[data-id="${CSS.escape(selected.id)}"]`,
                      )
                      ?.focus()
                  }
                />
              ) : (
                <p className={styles.muted}>
                  Select a component on the canvas to inspect and edit it.
                </p>
              ))}
            {tab === "chat" && <ChatPanel />}
            {tab === "history" && <EventLog events={events} />}
          </>
        )}
      </div>
    </>
  );

  return (
    <>
      <section className={styles.canvas} aria-label="Board">
        <Canvas graph={graph} sim={sim} spofs={scan.spofs} />
        {graph.nodes.length === 0 && (
          <p className={styles.canvasHint}>
            Design by voice:{" "}
            <em>“users hit a load balancer in front of three API servers and Postgres”</em>
          </p>
        )}
      </section>
      {compact ? (
        <BottomSheet
          snap={snap}
          onSnap={setSnap}
          peek={
            problem ? (
              slo.checks.every((c) => c.pass !== false) ? (
                <>
                  <strong>All SLOs passing</strong> · Finish when ready
                </>
              ) : (
                <>
                  <strong>
                    SLOs {passing(slo.checks)} of {slo.checks.length} passing
                  </strong>{" "}
                  · next: {slo.checks.find((c) => c.pass === false)?.label}
                </>
              )
            ) : challengeId ? (
              <>
                <strong>Challenge</strong> · success {percent(sim.e2e.successRate)}
              </>
            ) : sim.bottleneck ? (
              <>
                <strong>Bottleneck</strong> · {label(sim.bottleneck.id)} · ρ{" "}
                {sim.bottleneck.rho.toFixed(2)}
              </>
            ) : (
              <>
                <strong>Success {percent(sim.e2e.successRate)}</strong> · no bottleneck
              </>
            )
          }
        >
          {body}
        </BottomSheet>
      ) : (
        <aside className={styles.binder} aria-label="Side panel">
          {body}
        </aside>
      )}
    </>
  );
}

interface TopActionsProps {
  compact: boolean;
  interview: boolean;
  hasNodes: boolean;
  onFinish(): void;
  onRename(): void;
}

/** The board's actions: a dock of paper tiles, or icon buttons in the phone top bar (docs/design §5.9). Inside the React Flow provider: exports read the layout. */
function TopActions({ compact, interview, hasNodes, onFinish, onRename }: TopActionsProps) {
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const setChaosOpen = useBoardStore((s) => s.setChaosOpen);
  const reviewOpen = useBoardStore((s) => s.reviewOpen);
  const setReviewOpen = useBoardStore((s) => s.setReviewOpen);
  const notify = useBoardStore((s) => s.notify);
  const canUndo = useBoardStore((s) => s.undoStack.length > 0);
  const canRedo = useBoardStore((s) => s.redoStack.length > 0);
  const runExport = useExport();
  // FR-042: a read-only link with the design in the hash. Too large → point at the JSON export.
  const share = async () => {
    const { board } = useBoardStore.getState();
    if (!board) return;
    const url = shareUrl(board, window.location.origin);
    if (!url.ok) return notify(url.error, false);
    if ((await copyShareLink(url.value)) === "copied")
      notify("Link copied. Anyone with it sees a read-only copy.", false);
  };
  const exportItems = EXPORT_KINDS.map((kind) => ({
    label: compact ? `Export ${EXPORT_LABEL[kind]}` : EXPORT_LABEL[kind],
    icon: <DownloadSimple size={16} aria-hidden />,
    onSelect: () => void runExport(kind),
  }));

  return (
    <div className={compact ? styles.topActions : styles.dock}>
      <AddMenu compact={compact} />
      {!compact && hasNodes && (
        <>
          <button type="button" className={`${styles.tile} ${styles.periwinkle}`} onClick={share}>
            <ShareNetwork size={22} aria-hidden /> <span className={styles.tip}>Share</span>
          </button>
          <OverflowMenu
            label="Export"
            buttonClassName={`${styles.tile} ${styles.butter}`}
            trigger={
              <>
                <DownloadSimple size={22} aria-hidden /> <span className={styles.tip}>Export</span>
              </>
            }
            items={exportItems}
          />
        </>
      )}
      {!compact && interview && (
        <button type="button" className={`${styles.tile} ${styles.green}`} onClick={onFinish}>
          <Flag size={22} aria-hidden /> <span className={styles.tip}>Finish</span>
        </button>
      )}
      {!compact && !interview && hasNodes && (
        <button
          type="button"
          className={`${styles.tile} ${styles.green}`}
          data-active={reviewOpen || undefined}
          onClick={() => setReviewOpen(true)}
          title="Review the design (R)"
        >
          <ListMagnifyingGlass size={22} aria-hidden /> <span className={styles.tip}>Review</span>
        </button>
      )}
      {!compact && hasNodes && (
        <button type="button" className={`${styles.tile} ${styles.butter}`} onClick={() => setChaosOpen(true)}>
          <Lightning size={22} aria-hidden /> <span className={styles.tip}>Chaos</span>
        </button>
      )}
      <button
        type="button"
        className={compact ? styles.iconButton : styles.tile}
        onClick={undo}
        disabled={!canUndo}
        aria-label="Undo"
        title="Undo (⌘Z)"
      >
        <ArrowArcLeft size={compact ? 16 : 22} aria-hidden />
        {!compact && <span className={styles.tip}>Undo</span>}
      </button>
      <button
        type="button"
        className={compact ? styles.iconButton : styles.tile}
        onClick={redo}
        disabled={!canRedo}
        aria-label="Redo"
        title="Redo (⇧⌘Z)"
      >
        <ArrowArcRight size={compact ? 16 : 22} aria-hidden />
        {!compact && <span className={styles.tip}>Redo</span>}
      </button>
      {compact && (
        <OverflowMenu
          items={[
            ...(interview
              ? [{ label: "Finish interview", icon: <Flag size={16} aria-hidden />, onSelect: onFinish }]
              : hasNodes
                ? [{ label: "Review design", icon: <ListMagnifyingGlass size={16} aria-hidden />, onSelect: () => setReviewOpen(true) }]
                : []),
            ...(hasNodes
              ? [{ label: "Share link", icon: <ShareNetwork size={16} aria-hidden />, onSelect: share }, ...exportItems]
              : []),
            ...(hasNodes ? [{ label: "Chaos", icon: <Lightning size={16} aria-hidden />, onSelect: () => setChaosOpen(true) }] : []),
            { label: "Rename board", icon: <PencilSimpleLine size={16} aria-hidden />, onSelect: onRename },
          ]}
        />
      )}
    </div>
  );
}

export function BoardScreen({ id }: { id: string }) {
  const [tab, setTab] = useState<PanelTab>("metrics");
  const { status, board, events, persistent, load, rename } = useBoardStore();
  const requestFinish = useBoardStore((s) => s.requestFinish);
  const setReviewOpen = useBoardStore((s) => s.setReviewOpen);
  const { compact } = useCompactLayout();
  const nameInput = useRef<HTMLInputElement>(null);
  const finish = () => {
    setReviewOpen(false);
    setTab("interview");
    requestFinish();
  };

  useEffect(() => {
    void load(id);
  }, [id, load]);

  const problem =
    board?.mode === "interview" && board.problemId
      ? (PROBLEMS[board.problemId as ProblemId] ?? null)
      : null;
  const interview = problem ? readInterview(board?.interview) : null;
  const challengeId = board?.mode === "design" ? board.problemId : null;
  // Interview and challenge boards open on their own tab.
  const boardId = board?.id;
  const firstTab = problem ? "interview" : challengeId ? "challenge" : "metrics";
  useEffect(() => {
    if (boardId) setTab(firstTab);
  }, [boardId, firstTab]);

  if (status === "missing") {
    return (
      <main className={styles.message}>
        <Dithered404 className={notFound.small} />
        <h1>Board not found</h1>
        <p className={styles.muted}>It may have been deleted, or it lives in another browser.</p>
        <Link href="/" className={styles.button}>
          Back home
        </Link>
      </main>
    );
  }

  if (status !== "ready" || !board) {
    return (
      <main className={styles.message} aria-busy="true">
        <p className={styles.muted}>Loading board…</p>
      </main>
    );
  }

  const actions = (
    <TopActions
      compact={compact}
      interview={!!problem}
      hasNodes={board.graph.nodes.length > 0}
      onFinish={finish}
      onRename={() => {
        nameInput.current?.focus();
        nameInput.current?.select();
      }}
    />
  );

  return (
    <ReactFlowProvider>
      <BoardKeyboard />
      <div className={styles.screen} data-screen>
        <header className={styles.topbar}>
          <Link href="/" className={styles.brand} aria-label="Archie home">
            <ArrowLeft size={16} aria-hidden />
            <LogoMark size={20} />
            <span>Archie</span>
          </Link>
          {(problem || challengeId) && <span className={styles.modeTag}>{problem ? "Interview" : "Challenge"} ·</span>}
          <input
            ref={nameInput}
            key={board.name}
            className={styles.name}
            defaultValue={board.name}
            aria-label="Board name"
            maxLength={80}
            onBlur={(e) => rename(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
          {compact && actions}
        </header>
        {!persistent && (
          <p className={styles.banner} role="status">
            This browser won’t save boards. Use Export → JSON to keep your work.
          </p>
        )}
        <main className={styles.main}>
          {board.graph.nodes.length === 0 && !problem ? (
            <>
              <section className={styles.canvas} aria-label="Board">
                <EmptyBoard />
              </section>
              <aside className={styles.panel} aria-label="Side panel" tabIndex={0}>
                <h2 className={styles.panelTitle}>History</h2>
                <EventLog events={events} />
              </aside>
            </>
          ) : (
            <SimulatedBoard
              graph={board.graph}
              tab={tab}
              onTab={setTab}
              problem={problem}
              interview={interview}
              challengeId={challengeId}
            />
          )}
        </main>
        <div className={styles.bottom} data-bottom-bar>
          {!compact && actions}
          <CommandBar />
        </div>
      </div>
    </ReactFlowProvider>
  );
}
