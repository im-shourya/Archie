import { create } from "zustand";
import {
  applyBatch,
  changedNodeIds,
  type ApplyResult,
  type BoardEvent,
  type EventSource,
  type Graph,
} from "@archie/simulator";
import { getRepository, MAX_CHAT_TURNS, newId, type Board, type ChatTurn } from "@archie/database";

/**
 * Board store (docs/04 · State). Single source of truth for the open board.
 * Every graph change goes through `apply` (docs/08). Undo restores exact snapshots.
 */

export const UNDO_DEPTH = 200;

/** Node ids referenced by the most recent change that had ops ("it" in "bring it back"). */
export function recentNodeIds(events: readonly BoardEvent[]): string[] {
  for (let i = events.length - 1; i >= 0; i--) {
    const ops = events[i]!.ops;
    if (ops.length === 0) continue;
    const ids = new Set<string>();
    for (const op of ops) {
      if ("id" in op && op.id) ids.add(op.id);
      if ("from" in op) ids.add(op.from).add(op.to);
      if (op.type === "insertBetween" && op.node.id) ids.add(op.node.id);
    }
    return [...ids];
  }
  return [];
}
const SAVE_DEBOUNCE_MS = 500;
/** How many earlier chat turns go to the AI with each command (docs/12 · Conversation memory). */
export const CONVERSATION_TURNS = 10;
const TURN_CHARS = 600;

/**
 * The chat turns sent to /api/command as context: oldest first, errors left out (they say
 * nothing about the design), each cut to the API's 600-character limit.
 */
export function conversationContext(chat: readonly ChatTurn[] | undefined): { role: ChatTurn["role"]; text: string }[] {
  return (chat ?? [])
    .filter((t) => t.kind !== "error")
    .slice(-CONVERSATION_TURNS)
    .map((t) => ({ role: t.role, text: t.text.length > TURN_CHARS ? `${t.text.slice(0, TURN_CHARS - 1)}…` : t.text }));
}

export interface ApplyMeta {
  utterance: string | null;
  source: EventSource;
  timings?: BoardEvent["timings"];
}

interface BoardState {
  status: "idle" | "loading" | "ready" | "missing";
  persistent: boolean;
  board: Board | null;
  events: BoardEvent[];
  undoStack: Graph[];
  redoStack: Graph[];
  /** Nodes touched by the last change, for the pulse animation. */
  changed: { ids: string[]; at: number };
  /** Node ids selected on the canvas (mirrored from React Flow for the panels). */
  selection: string[];
  setSelection(ids: string[]): void;
  /**
   * A node to select on the canvas, set by actions outside it (Add ▾). The canvas applies it to
   * React Flow, whose selection then flows back into `selection`, and clears it.
   */
  selectRequest: string | null;
  requestSelect(id: string | null): void;
  /** Nodes an AI answer or question refers to, highlighted while the user looks at it. */
  focus: string[];
  setFocus(ids: string[]): void;
  /** A toast raised outside the command bar (Inspector edits); the command bar shows it. */
  notice: { id: number; message: string; undoable: boolean } | null;
  notify(message: string, undoable: boolean): void;
  load(id: string): Promise<void>;
  apply(ops: readonly unknown[], meta: ApplyMeta): ApplyResult;
  undo(): boolean;
  redo(): boolean;
  setPinned(nodeId: string, position: { x: number; y: number } | null): void;
  rename(name: string): void;
  /** Append one line to the board's chat log (docs/17 · Chat) and save it. */
  addChat(turn: Omit<ChatTurn, "id" | "at">): void;
  clearChat(): void;
  /**
   * Text typed in the Chat panel, waiting for the command bar to run it through the same
   * fast path → AI pipeline as the bar itself. The command bar consumes and clears it.
   */
  chatSubmit: { id: number; text: string } | null;
  submitFromChat(text: string): void;
  consumeChatSubmit(): void;
  /** Interview and challenge boards: replace the saved progress (transcript, scorecard, hints). */
  setInterview(interview: unknown): void;
  /** Save a design to compare later edits against, or null to stop. Not an undo step. */
  setCompareTo(graph: Graph | null): void;
  /**
   * Set by the top bar's Finish button and consumed by the Interview panel, which opens its
   * confirm dialog. A flag rather than an event: the panel may mount after the click (lazy, tab switch).
   */
  finishPending: boolean;
  /** Design review panel (docs/design §5.7): shown in place of the side panel's tab body. */
  reviewOpen: boolean;
  /** Closes the chaos panel too: the side panel shows one of them at a time. */
  setReviewOpen(open: boolean): void;
  chaosOpen: boolean;
  setChaosOpen(open: boolean): void;
  /** Traffic particles stopped by hand (reduced motion stops them without asking). */
  paused: boolean;
  togglePaused(): void;
  /** Bumped when something on phones needs the bottom sheet fully open (Finish → scorecard). */
  sheetRequest: number;
  requestFinish(): void;
  consumeFinish(): void;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
/** The board waiting for its debounced save, and event writes still in flight. */
let pendingBoard: Board | null = null;
const inFlight = new Set<Promise<void>>();

function track(write: Promise<void>): void {
  inFlight.add(write);
  void write.finally(() => inFlight.delete(write));
}

function scheduleSave(board: Board): void {
  pendingBoard = board;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void flushWrites(), SAVE_DEBOUNCE_MS);
}

let askedToPersist = false;
/** Once there is something worth keeping, ask the browser not to evict it. Refusal is fine. */
function keepStorage(): void {
  if (askedToPersist) return;
  askedToPersist = true;
  void globalThis.navigator?.storage?.persist?.().catch(() => {});
}

/**
 * Write the pending board now and wait for every event write. Called before another screen reads
 * the repository (replay, opening a board) and on pagehide, so a change made just before leaving
 * the board isn't lost or read stale.
 */
export async function flushWrites(): Promise<void> {
  clearTimeout(saveTimer);
  const board = pendingBoard;
  pendingBoard = null;
  if (board) {
    track(
      getRepository()
        .then((repo) => repo.saveBoard(board))
        .then(keepStorage)
        .catch((err) => console.error("[archie] failed to save board", err)),
    );
  }
  await Promise.all([...inFlight]);
}

if (typeof window !== "undefined") window.addEventListener("pagehide", () => void flushWrites());

function logEvent(boardId: string, event: BoardEvent): void {
  track(
    getRepository()
      .then((repo) => repo.appendEvent(boardId, event))
      .catch((err) => console.error("[archie] failed to log event", err)),
  );
}

export const useBoardStore = create<BoardState>()((set, get) => {
  /** Replace the graph, record history and persistence. Shared by apply/undo/redo. */
  function commit(graph: Graph, changedIds: string[], event: Omit<BoardEvent, "id" | "at" | "versionAfter">) {
    const { board } = get();
    if (!board) return;
    const at = Date.now();
    const next: Board = { ...board, graph, updatedAt: at };
    const logged: BoardEvent = { ...event, id: newId(), at, versionAfter: graph.version };
    set((s) => ({ board: next, events: [...s.events, logged], changed: { ids: changedIds, at } }));
    scheduleSave(next);
    logEvent(board.id, logged);
  }

  return {
    status: "idle",
    persistent: true,
    paused: false,
    togglePaused: () => set((s) => ({ paused: !s.paused })),
    board: null,
    events: [],
    undoStack: [],
    redoStack: [],
    changed: { ids: [], at: 0 },
    selection: [],
    selectRequest: null,
    focus: [],
    notice: null,
    finishPending: false,
    chatSubmit: null,
    sheetRequest: 0,
    reviewOpen: false,
    chaosOpen: false,
    setChaosOpen: (open) => set({ chaosOpen: open, reviewOpen: false }),

    setReviewOpen(open) {
      set({ reviewOpen: open, chaosOpen: false });
    },

    requestFinish() {
      set((s) => ({ finishPending: true, sheetRequest: s.sheetRequest + 1 }));
    },

    consumeFinish() {
      set({ finishPending: false });
    },

    notify(message, undoable) {
      set({ notice: { id: Date.now(), message, undoable } });
    },

    requestSelect(id) {
      set({ selectRequest: id });
    },

    setFocus(ids) {
      const current = get().focus;
      if (ids.length === current.length && ids.every((id, i) => id === current[i])) return;
      set({ focus: ids });
    },

    setSelection(ids) {
      const current = get().selection;
      if (ids.length === current.length && ids.every((id, i) => id === current[i])) return;
      set({ selection: ids });
    },

    async load(id) {
      set({ status: "loading", board: null, events: [], undoStack: [], redoStack: [], selection: [], focus: [], reviewOpen: false, chaosOpen: false, chatSubmit: null });
      await flushWrites();
      const repo = await getRepository();
      const [board, events] = await Promise.all([repo.getBoard(id), repo.listEvents(id)]);
      if (get().status !== "loading") return;
      set(
        board
          ? { status: "ready", board, events, persistent: repo.persistent }
          : { status: "missing", persistent: repo.persistent },
      );
    },

    apply(ops, meta) {
      const { board } = get();
      if (!board) return { ok: false, errors: [{ opIndex: -1, code: "INVALID_OP", message: "no board open" }] };
      const result = applyBatch(board.graph, ops);
      if (!result.ok) return result;
      set((s) => ({ undoStack: [...s.undoStack, board.graph].slice(-UNDO_DEPTH), redoStack: [] }));
      commit(result.graph, result.changedNodeIds, {
        utterance: meta.utterance,
        source: meta.source,
        // Validated by applyBatch above.
        ops: ops as BoardEvent["ops"],
        ...(meta.timings ? { timings: meta.timings } : {}),
      });
      return result;
    },

    undo() {
      const { board, undoStack } = get();
      const previous = undoStack.at(-1);
      if (!board || !previous) return false;
      // Versions only move forward so in-flight AI responses detect the change (FR-035).
      const restored = { ...previous, version: board.graph.version + 1 };
      set((s) => ({ undoStack: s.undoStack.slice(0, -1), redoStack: [...s.redoStack, board.graph] }));
      commit(restored, changedNodeIds(board.graph, restored), { utterance: null, source: "undo", ops: [] });
      return true;
    },

    redo() {
      const { board, redoStack } = get();
      const next = redoStack.at(-1);
      if (!board || !next) return false;
      const restored = { ...next, version: board.graph.version + 1 };
      set((s) => ({ redoStack: s.redoStack.slice(0, -1), undoStack: [...s.undoStack, board.graph] }));
      commit(restored, changedNodeIds(board.graph, restored), { utterance: null, source: "redo", ops: [] });
      return true;
    },

    setPinned(nodeId, position) {
      const { board } = get();
      if (!board) return;
      // Layout-only: not an op, not in undo history.
      const nodes = board.graph.nodes.map((n) => {
        if (n.id !== nodeId) return n;
        const { pinned: _old, ...rest } = n;
        return position ? { ...rest, pinned: position } : rest;
      });
      const next = { ...board, graph: { ...board.graph, nodes }, updatedAt: Date.now() };
      set({ board: next });
      scheduleSave(next);
    },

    addChat(turn) {
      const { board } = get();
      const text = turn.text.trim().slice(0, 4000);
      if (!board || !text) return;
      const at = Date.now();
      const chat = [...(board.chat ?? []), { ...turn, text, id: newId(), at }].slice(-MAX_CHAT_TURNS);
      const next = { ...board, chat, updatedAt: at };
      set({ board: next });
      scheduleSave(next);
    },

    clearChat() {
      const { board } = get();
      if (!board?.chat?.length) return;
      const next = { ...board, chat: [], updatedAt: Date.now() };
      set({ board: next });
      scheduleSave(next);
    },

    submitFromChat(text) {
      if (text.trim()) set({ chatSubmit: { id: Date.now(), text: text.trim() } });
    },

    consumeChatSubmit() {
      set({ chatSubmit: null });
    },

    setInterview(interview) {
      const { board } = get();
      if (!board) return;
      const next = { ...board, interview, updatedAt: Date.now() };
      set({ board: next });
      scheduleSave(next);
    },

    setCompareTo(graph) {
      const { board } = get();
      if (!board) return;
      const { compareTo: _old, ...rest } = board;
      const next: Board = { ...rest, ...(graph ? { compareTo: graph } : {}), updatedAt: Date.now() };
      set({ board: next });
      scheduleSave(next);
    },

    rename(name) {
      const { board } = get();
      const trimmed = name.trim().slice(0, 80);
      if (!board || !trimmed || trimmed === board.name) return;
      const next = { ...board, name: trimmed, updatedAt: Date.now() };
      set({ board: next });
      scheduleSave(next);
    },
  };
});
