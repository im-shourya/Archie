"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { decodeBackup, decodeBoardFile, MAX_BACKUP_BYTES, type BackupBoard } from "@archie/database";
import { createBoardFromGraph } from "@/lib/boards";
import styles from "./home.module.css";

/** RecentBoards listens: a restore adds boards without leaving the page. */
export const BOARDS_CHANGED = "archie:boards-changed";

/** Open file: import an Export → JSON file as a new board (FR-043, docs/28 · backups). */
export function OpenFile() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  /** Always adds new boards; nothing already saved is overwritten. */
  async function restore(boards: BackupBoard[], skipped: number) {
    let restored = 0;
    try {
      for (const board of boards) {
        await createBoardFromGraph(board.name, board.graph);
        restored += 1;
      }
    } catch (err) {
      console.error(err);
      setError("Couldn’t save every board in this browser.");
    }
    const damaged = skipped > 0 ? ` ${skipped} damaged and skipped.` : "";
    setDone(`Restored ${restored} board${restored === 1 ? "" : "s"}.${damaged}`);
    window.dispatchEvent(new Event(BOARDS_CHANGED));
    setBusy(false);
  }

  async function open(file: File) {
    setError(null);
    setDone(null);
    if (file.size > MAX_BACKUP_BYTES) return setError("That file is larger than 20 MB.");
    setBusy(true);
    const text = await file.text();
    const backup = decodeBackup(text);
    if (backup?.ok) return restore(backup.value.boards, backup.value.skipped);
    const decoded = backup ?? decodeBoardFile(text);
    if (!decoded.ok) {
      setBusy(false);
      return setError(decoded.error);
    }
    try {
      router.push(`/b/${await createBoardFromGraph(decoded.value.name, decoded.value.graph)}`);
    } catch (err) {
      console.error(err);
      setError("Couldn’t save the board in this browser.");
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => input.current?.click()} disabled={busy}>
        {busy ? "Opening…" : "Open saved board"}
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        hidden
        data-testid="open-file"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (file) void open(file);
        }}
      />
      {done && (
        <span className={styles.fileError} role="status">
          {done}
        </span>
      )}
      {error && (
        <span className={styles.fileError} role="alert">
          {error}
        </span>
      )}
    </>
  );
}
