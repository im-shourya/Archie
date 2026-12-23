"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReactFlow } from "@xyflow/react";
import { Cloud, Lightning, Microphone, Waveform } from "@phosphor-icons/react/dist/ssr";
import { parseCommand, type FastPathAction } from "@archie/ai/fastpath";
import { getRepository } from "@archie/database";
import { isTyping } from "@/lib/keyboard";
import { useFit } from "../board/useFit";
import { conversationContext, recentNodeIds, useBoardStore } from "../store/board.store";
import { ClarifyChips } from "./ClarifyChips";
import { DegradedBanner } from "./DegradedBanner";
import { MicButton, VoiceLine } from "./MicButton";
import styles from "./commandbar.module.css";
import { useCommand, type AiOutcome } from "./useCommand";
import { speechErrorMessage, useSpeech } from "./useSpeech";

// Loads only when the server asks for a code, not with the board (NFR-015).
const AnswerCard = dynamic(() => import("./AnswerCard").then((m) => m.AnswerCard));
const ConfirmDialog = dynamic(() => import("./ConfirmDialog").then((m) => m.ConfirmDialog));
const AccessCodeDialog = dynamic(() => import("./AccessCodeDialog").then((m) => m.AccessCodeDialog));

/** Hands-free submits once dictation has been still this long (docs/03 · F-01). */
export const SETTLE_MS = 1200;
const MIN_HANDS_FREE_WORDS = 2;
const TOAST_MS = 10_000;

const EXAMPLES = [
  "Kill Redis",
  "Five replicas of the API",
  "Send fifty thousand requests a second, ninety percent reads",
  "Shard Postgres into two",
  "Bring it back",
  "Connect the workers to search",
];

type Badge =
  | { tier: "local"; ms: number }
  | { tier: "ai"; ms: number }
  | { tier: "none" }
  | null;

interface Toast {
  id: number;
  message: string;
  undoable: boolean;
  /** Utterance to re-send from the toast's Retry button (AI errors). */
  retry?: string | null;
  requestId?: string | null;
  /** Errors are announced assertively (doc 06 · Accessibility); everything else politely. */
  error?: boolean;
}

function formatMs(ms: number): string {
  if (ms < 0.1) return "<0.1 ms";
  return ms < 10 ? `${ms.toFixed(1)} ms` : `${Math.round(ms)} ms`;
}

const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** A typed or spoken answer to a clarifying question: "2", or (part of) one option's text. */
export function matchOption(text: string, options: readonly string[]): string | null {
  const t = text.trim().toLowerCase().replace(/[.!?]+$/, "");
  if (/^[1-4]$/.test(t)) return options[Number(t) - 1] ?? null;
  const exact = options.find((o) => o.toLowerCase() === t);
  if (exact) return exact;
  const partial = options.filter((o) => o.toLowerCase().includes(t) || t.includes(o.toLowerCase()));
  return t.length >= 2 && partial.length === 1 ? partial[0]! : null;
}

export function CommandBar() {
  const graph = useBoardStore((s) => s.board?.graph);
  const events = useBoardStore((s) => s.events);
  const apply = useBoardStore((s) => s.apply);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const notice = useBoardStore((s) => s.notice);
  const interviewMode = useBoardStore((s) => s.board?.mode === "interview");
  const addChat = useBoardStore((s) => s.addChat);
  const chatSubmit = useBoardStore((s) => s.chatSubmit);
  const consumeChatSubmit = useBoardStore((s) => s.consumeChatSubmit);
  const { getNodes, zoomIn, zoomOut } = useReactFlow();
  const fit = useFit();

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [badge, setBadge] = useState<Badge>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [handsFree, setHandsFree] = useState(false);
  const [armed, setArmed] = useState(false);
  /** Text the user cancelled auto-submit for (Escape). Typing anything new re-arms. */
  const [pausedText, setPausedText] = useState<string | null>(null);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [exampleIndex, setExampleIndex] = useState(0);
  /** The utterance being handled by the AI, so a late result only clears the bar if it's unchanged. */
  const submitted = useRef("");

  // Every AI outcome is also a line in the board's chat log (docs/17 · Chat).
  const onOutcome = useCallback((outcome: AiOutcome) => {
    const id = Date.now();
    switch (outcome.type) {
      case "applied":
        setBadge({ tier: "ai", ms: outcome.ms });
        setText((t) => (t.trim() === submitted.current ? "" : t));
        setToast({ id, message: outcome.message, undoable: true });
        addChat({ role: "assistant", text: outcome.message || "Done.", kind: "ops" });
        return;
      case "noop":
        setBadge(null);
        setToast({ id, message: outcome.message, undoable: false });
        addChat({ role: "assistant", text: outcome.message || "Nothing to change.", kind: "noop" });
        return;
      case "reply": {
        const options = outcome.options?.length ? ` (${outcome.options.join(" · ")})` : "";
        addChat({
          role: "assistant",
          text: outcome.message + options,
          kind: outcome.kind,
          ...(outcome.focus.length ? { focus: outcome.focus.slice(0, 20) } : {}),
        });
        return;
      }
      case "stale": {
        const message = "The board changed while I was thinking. Please say that again.";
        setBadge(null);
        setToast({ id, message, undoable: false });
        addChat({ role: "assistant", text: message, kind: "error" });
        return;
      }
      case "error":
        setBadge({ tier: "none" });
        setToast({ id, message: outcome.message, undoable: false, retry: outcome.retry, requestId: outcome.requestId, error: true });
        addChat({ role: "assistant", text: outcome.message, kind: "error" });
    }
  }, [addChat]);
  const ai = useCommand(onOutcome);

  const history = useMemo(
    () => events.map((e) => e.utterance).filter((u): u is string => !!u),
    [events],
  );
  /** Context for an AI call, read before this turn is logged so the AI doesn't see it twice. */
  const context = useCallback(
    (selection: string[]) => ({
      selection,
      history,
      conversation: conversationContext(useBoardStore.getState().board?.chat),
    }),
    [history],
  );

  useEffect(() => {
    void getRepository()
      .then((repo) => repo.getSetting("handsFree"))
      .then(setHandsFree);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setExampleIndex((i) => (i + 1) % EXAMPLES.length), 4000);
    return () => clearInterval(id);
  }, []);

  // Edits made elsewhere (the Inspector) report through the same toast, with Undo.
  useEffect(() => {
    if (notice) setToast({ id: notice.id, message: notice.message, undoable: notice.undoable });
  }, [notice]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  const toggleHandsFree = useCallback(() => {
    setHandsFree((on) => {
      void getRepository().then((repo) => repo.setSetting("handsFree", !on));
      return !on;
    });
  }, []);

  const runAction = useCallback(
    (action: FastPathAction) => {
      if (action === "undo") return undo();
      if (action === "redo") return redo();
      if (action === "fit") void fit();
      if (action === "zoomIn") void zoomIn({ duration: 200 });
      if (action === "zoomOut") void zoomOut({ duration: 200 });
      return true;
    },
    [undo, redo, fit, zoomIn, zoomOut],
  );

  /** Clear the bar after a local command, unless the text came from the Chat panel. */
  const clearIfSent = (utterance: string) => setText((t) => (t.trim() === utterance ? "" : t));

  const submit = useCallback(
    (raw: string) => {
      const utterance = raw.trim();
      if (!utterance || !graph) return;
      setArmed(false);
      setHistoryIndex(null);
      const started = performance.now();
      const selection = getNodes().filter((n) => n.selected).map((n) => n.id);

      // An answer to the open clarifying question (docs/13 §6).
      if (ai.state.phase === "clarify") {
        const choice = matchOption(utterance, ai.state.options);
        if (choice) {
          setHint(null);
          const ctx = context(selection);
          addChat({ role: "user", text: utterance });
          ai.choose(choice, ctx);
          return;
        }
      }

      const result = parseCommand(utterance, graph, { selection, recent: recentNodeIds(events) });
      const ctx = context(selection);
      addChat({ role: "user", text: utterance });

      if (!result) {
        // Tier 2: the AI, unless it's unavailable (docs/15 · Degraded mode).
        if (ai.degraded) {
          setBadge({ tier: "none" });
          const message = "I need the AI for that one. Try a simpler command like “kill redis”.";
          setHint(message);
          addChat({ role: "assistant", text: message, kind: "error" });
          return;
        }
        setHint(null);
        submitted.current = utterance;
        void ai.run(utterance, ctx);
        return;
      }

      // A local command supersedes any pending AI question or answer.
      if (ai.state.phase !== "idle" && ai.state.phase !== "thinking") ai.cancel();

      if (result.kind === "action") {
        const ok = runAction(result.action);
        setBadge({ tier: "local", ms: performance.now() - started });
        setHint(null);
        clearIfSent(utterance);
        const message = ok ? result.summary : `Nothing to ${result.action}`;
        setToast({ id: Date.now(), message, undoable: false });
        addChat({ role: "assistant", text: message, kind: "local" });
        return;
      }

      const applied = apply(result.ops, { utterance, source: "fastpath" });
      const ms = performance.now() - started;
      if (!applied.ok) {
        // Should be impossible: parseCommand validated the ops against this graph.
        setBadge({ tier: "none" });
        setHint("That change isn’t valid for this board.");
        addChat({ role: "assistant", text: "That change isn’t valid for this board.", kind: "error" });
        return;
      }
      setBadge({ tier: "local", ms });
      setHint(null);
      clearIfSent(utterance);
      setToast({ id: Date.now(), message: result.summary, undoable: true });
      addChat({ role: "assistant", text: result.summary, kind: "local" });
    },
    [graph, events, apply, getNodes, runAction, ai, context, addChat],
  );

  /** A clarify chip, number key or typed answer: logged as the user's reply, then re-sent. */
  const chooseOption = useCallback(
    (option: string) => {
      const ctx = context(getNodes().filter((n) => n.selected).map((n) => n.id));
      addChat({ role: "user", text: option });
      ai.choose(option, ctx);
    },
    [ai, addChat, context, getNodes],
  );

  // Text sent from the Chat panel runs through exactly the same pipeline as the bar.
  useEffect(() => {
    if (!chatSubmit) return;
    consumeChatSubmit();
    submit(chatSubmit.text);
  }, [chatSubmit, consumeChatSubmit, submit]);

  // Browser speech fallback (FR-062): interim text streams into the bar; the final result submits.
  const speech = useSpeech({
    onInterim: (interim) => {
      setText(interim);
      setHistoryIndex(null);
    },
    onFinal: (final) => {
      setText(final);
      submit(final);
    },
    onError: (error) => setToast({ id: Date.now(), message: speechErrorMessage(error), undoable: false, error: true }),
  });

  useEffect(() => {
    if (!speech.listening) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") speech.stop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [speech]);

  // Hands-free: submit once the dictated text stops changing (docs/03 · F-01).
  useEffect(() => {
    if (!handsFree || wordCount(text) < MIN_HANDS_FREE_WORDS || text === pausedText) {
      setArmed(false);
      return;
    }
    setArmed(true);
    const id = setTimeout(() => submit(text), SETTLE_MS);
    return () => clearTimeout(id);
  }, [text, handsFree, pausedText, submit]);

  // Global shortcuts: "/" or ⌘K focuses the bar, H toggles hands-free.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTyping(e.target)) return;
      if (e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "h") {
        e.preventDefault();
        toggleHandsFree();
      } else if (ai.state.phase === "clarify" && /^[1-4]$/.test(e.key)) {
        const choice = ai.state.options[Number(e.key) - 1];
        if (!choice) return;
        e.preventDefault();
        chooseOption(choice);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleHandsFree, ai, chooseOption]);

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      speech.stop();
      submit(text);
    } else if (ai.state.phase === "clarify" && text === "" && /^[1-4]$/.test(e.key)) {
      const choice = ai.state.options[Number(e.key) - 1];
      if (!choice) return;
      e.preventDefault();
      chooseOption(choice);
    } else if (e.key === "Escape" && ai.state.phase !== "idle") {
      ai.cancel();
    } else if (e.key === "Escape") {
      if (armed) setPausedText(text);
      else e.currentTarget.blur();
    } else if (e.key === "ArrowUp" && !text.includes("\n") && history.length > 0) {
      e.preventDefault();
      const next = historyIndex === null ? history.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(next);
      setText(history[next]!);
    } else if (e.key === "ArrowDown" && historyIndex !== null) {
      e.preventDefault();
      const next = historyIndex + 1;
      setHistoryIndex(next >= history.length ? null : next);
      setText(next >= history.length ? "" : history[next]!);
    }
  }

  return (
    <footer className={styles.wrap}>
      <div className={styles.live} aria-live="polite">
        {ai.degraded && <DegradedBanner />}
        {ai.state.phase === "clarify" && (
          <ClarifyChips
            message={ai.state.message}
            options={ai.state.options}
            onChoose={chooseOption}
            onDismiss={ai.cancel}
          />
        )}
        {ai.state.phase === "answer" && (
          <AnswerCard message={ai.state.message} focus={ai.state.focus} onHighlight={ai.setFocus} onDismiss={ai.cancel} />
        )}
        {toast && (
          <div className={styles.toast} key={toast.id} role={toast.error ? "alert" : "status"}>
            <span>{toast.message}</span>
            {toast.undoable && (
              <button
                type="button"
                className={styles.toastButton}
                onClick={() => {
                  undo();
                  setToast(null);
                }}
              >
                Undo
              </button>
            )}
            {toast.retry && (
              <button
                type="button"
                className={styles.toastButton}
                onClick={() => {
                  const retry = toast.retry!;
                  setToast(null);
                  submitted.current = retry;
                  void ai.run(retry, context(getNodes().filter((n) => n.selected).map((n) => n.id)));
                }}
              >
                Retry
              </button>
            )}
            {toast.requestId && <span className={styles.requestId}>ref {toast.requestId.slice(0, 8)}</span>}
          </div>
        )}
        {hint && <p className={styles.hint}>{hint}</p>}
      </div>
      <div className={styles.bar}>
        {speech.supported ? (
          <MicButton listening={speech.listening} onToggle={speech.listening ? speech.stop : speech.start} />
        ) : (
          <Microphone className={styles.mic} size={18} aria-hidden />
        )}
        {speech.listening && <VoiceLine />}
        <textarea
          ref={inputRef}
          className={styles.input}
          value={text}
          rows={1}
          placeholder={
            interviewMode ? "Change the board: “add a Redis cache in front of Postgres”" : `Try: “${EXAMPLES[exampleIndex]}”`
          }
          aria-label="Command"
          aria-describedby="command-help"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setHistoryIndex(null);
            if (hint) setHint(null);
          }}
          onKeyDown={onKeyDown}
        />
        <span id="command-help" className={styles.srOnly}>
          Enter to run. Press slash or Command K to focus, H to toggle hands-free.
        </span>
        {armed && <span key={text} className={styles.ring} aria-label="Sending when you stop talking" role="img" />}
        <span
          className={styles.badge}
          data-tier={ai.state.phase === "thinking" ? "thinking" : (badge?.tier ?? "idle")}
          data-testid="latency-badge"
        >
          {ai.state.phase === "thinking" && (ai.state.slow ? "still thinking…" : "thinking…")}
          {ai.state.phase !== "thinking" && badge?.tier === "ai" && (
            <>
              <Cloud size={12} weight="bold" aria-hidden /> AI · {formatSeconds(badge.ms)}
            </>
          )}
          {ai.state.phase !== "thinking" && badge?.tier === "local" && (
            <>
              <Lightning size={12} weight="bold" aria-hidden /> local · {formatMs(badge.ms)}
            </>
          )}
          {ai.state.phase !== "thinking" && badge?.tier === "none" && "— not understood"}
        </span>
        <button
          type="button"
          className={styles.handsFree}
          aria-pressed={handsFree}
          onClick={toggleHandsFree}
          title="Hands-free: send automatically when you stop talking (H)"
        >
          <Waveform size={14} weight="bold" aria-hidden /> Hands-free
        </button>
      </div>
      {ai.state.phase === "code" && (
        <AccessCodeDialog
          error={ai.state.error}
          retryAt={ai.state.retryAt}
          onSubmit={ai.submitCode}
          onCancel={ai.cancel}
        />
      )}
      {ai.state.phase === "confirm" && (
        <ConfirmDialog message={ai.state.message} count={ai.state.ops.length} onConfirm={ai.confirm} onCancel={ai.cancel} />
      )}
    </footer>
  );
}
