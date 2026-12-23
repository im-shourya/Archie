"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Trash } from "@phosphor-icons/react/dist/ssr";
import { encodeBackup, getRepository, type BoardSummary } from "@archie/database";
import { FAMILY } from "@archie/simulator";
import { BOARDS_CHANGED } from "./OpenFile";
import { sketch, SKETCH_H, SKETCH_W } from "./sketch";
import styles from "./recent.module.css";

function timeAgo(ms: number): string {
  const minutes = Math.round((Date.now() - ms) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(ms).toLocaleDateString();
}

/** The board's real graph, inked on the sheet. The card's text carries the meaning. */
function Drawing({ graph }: { graph: BoardSummary["graph"] }) {
  const { at, w, h } = sketch(graph);
  const r = Math.min(3, h / 4);
  const folder =
    `M0 ${r}Q0 0 ${r} 0H${w * 0.4}L${w * 0.52} ${h * 0.18}H${w - r}Q${w} ${h * 0.18} ${w} ${h * 0.18 + r}` +
    `V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}Z`;
  return (
    <svg viewBox={`0 0 ${SKETCH_W} ${SKETCH_H}`} className={styles.drawing} aria-hidden>
      {graph.edges.map((e) => {
        const a = at.get(e.from);
        const b = at.get(e.to);
        if (!a || !b) return null;
        // Out of the side that faces the other box; a pair in one column loops round the right.
        const out = b.x < a.x ? -w / 2 : w / 2;
        const into = b.x > a.x ? -w / 2 : w / 2;
        const mid = a.x === b.x ? a.x + w : (a.x + out + b.x + into) / 2;
        return <path key={e.id} className={styles.edge} d={`M${a.x + out} ${a.y}C${mid} ${a.y} ${mid} ${b.y} ${b.x + into} ${b.y}`} />;
      })}
      {graph.nodes.map((node) => {
        const { x, y } = at.get(node.id)!;
        return <path key={node.id} d={folder} data-family={FAMILY[node.kind]} className={styles.box} transform={`translate(${x - w / 2} ${y - h / 2})`} />;
      })}
    </svg>
  );
}

/** A paper folder with nothing drawn on it yet. */
function Folder({ children, sheet }: { children?: React.ReactNode; sheet?: React.ReactNode }) {
  return (
    <span className={styles.folder}>
      <span className={styles.back} />
      <span className={sheet ? styles.sheet : `${styles.sheet} ${styles.blank}`}>{sheet}</span>
      <span className={styles.front}>
        <span className={styles.pocket}>{children}</span>
      </span>
    </span>
  );
}

export function RecentBoards() {
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [persistent, setPersistent] = useState(true);

  const refresh = useCallback(async () => {
    const repo = await getRepository();
    setPersistent(repo.persistent);
    setBoards(await repo.listBoards());
  }, []);

  useEffect(() => {
    void refresh();
    const onChange = () => void refresh();
    window.addEventListener(BOARDS_CHANGED, onChange);
    return () => window.removeEventListener(BOARDS_CHANGED, onChange);
  }, [refresh]);

  async function downloadAll() {
    const { download } = await import("@/features/export/exportBoard");
    const all = await (await getRepository()).listBoards();
    const day = new Date().toISOString().slice(0, 10);
    download(`archie-backup-${day}.json`, new Blob([encodeBackup(all)], { type: "application/json" }));
  }

  async function remove(board: BoardSummary) {
    if (!window.confirm(`Delete “${board.name}”? This can’t be undone.`)) return;
    await (await getRepository()).deleteBoard(board.id);
    await refresh();
  }

  return (
    <section aria-labelledby="recent-heading" className={styles.section}>
      <h2 id="recent-heading" className={styles.heading}>
        Recent <em>boards</em>
      </h2>
      {!persistent && (
        <p className={styles.note} role="status">
          This browser won’t save boards between visits.
        </p>
      )}
      {boards !== null && boards.length > 0 && (
        <p className={styles.note}>
          Boards live only in this browser. A backup holds the designs, not chat or history.{" "}
          <button type="button" className={styles.backup} onClick={() => void downloadAll()}>
            Download all boards
          </button>
        </p>
      )}
      {boards === null ? (
        <p className={styles.note} aria-busy="true">
          Loading…
        </p>
      ) : boards.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.card} aria-hidden>
            <Folder />
          </span>
          <p className={styles.note}>No boards yet. Start with a template.</p>
        </div>
      ) : (
        <ul className={styles.cards}>
          {boards.map((b) => (
            <li key={b.id} className={styles.card}>
              <Link href={`/b/${b.id}`} className={styles.link}>
                <Folder sheet={b.graph.nodes.length > 0 && <Drawing graph={b.graph} />}>
                  <span className={styles.name}>{b.name}</span>
                  <span className={styles.details}>
                    {b.nodeCount} component{b.nodeCount === 1 ? "" : "s"} · {timeAgo(b.updatedAt)}
                  </span>
                </Folder>
              </Link>
              <button type="button" className={styles.delete} onClick={() => void remove(b)} aria-label={`Delete ${b.name}`}>
                <Trash size={20} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
