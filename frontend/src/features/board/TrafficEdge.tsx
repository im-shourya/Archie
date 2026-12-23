"use client";

import { memo } from "react";
import { X } from "@phosphor-icons/react/dist/ssr";
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type Edge, type EdgeProps } from "@xyflow/react";
import { compact } from "@/lib/format";
import { useBoardStore } from "../store/board.store";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";
import styles from "./board.module.css";

export type TrafficFlowEdge = Edge<
  {
    rps: number;
    errorRps: number;
    kind: "call" | "async" | "replication";
    traffic: "all" | "read" | "write";
    cut: boolean;
    fromLabel: string;
    toLabel: string;
    editable: boolean;
  },
  "traffic"
>;

const DURATION_S = 2.4;

/** Particles per edge grow with log10(rps): 1k → 2, 10k → 3, 100k → 4, 1M → 5 (docs/06). */
export function particleCount(rps: number): number {
  if (rps <= 0) return 0;
  return Math.min(5, Math.max(1, Math.round(Math.log10(rps)) - 1));
}

/** Remove a connection: the same validated op as "disconnect A from B", with Undo. */
export function disconnect(from: string, to: string, fromLabel: string, toLabel: string): void {
  const { apply, notify } = useBoardStore.getState();
  const result = apply([{ type: "disconnect", from, to }], { utterance: null, source: "inspector" });
  if (result.ok) notify(`Disconnected ${fromLabel} → ${toLabel}`, true);
}

function TrafficEdgeImpl({ id, source, target, selected, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, data }: EdgeProps<TrafficFlowEdge>) {
  const paused = useBoardStore((s) => s.paused);
  const reduced = usePrefersReducedMotion() || paused;
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  const rps = data?.rps ?? 0;
  const errorShare = rps > 0 ? (data?.errorRps ?? 0) / rps : 0;
  const count = particleCount(rps);
  const failing = errorShare > 0.01 ? Math.max(1, Math.round(count * errorShare)) : 0;
  const width = rps > 0 ? Math.min(2.5, 1 + Math.log10(rps + 1) / 4) : 1;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        className={[styles.edge, styles[`edge-${data?.kind ?? "call"}`], rps === 0 && !data?.cut && styles.edgeIdle, data?.cut && styles.edgeCut, selected && styles.edgeSelected].filter(Boolean).join(" ")}
        interactionWidth={data?.editable ? 18 : 0}
        style={{ strokeWidth: reduced ? width : Math.max(1, width - 0.5) }}
      />
      {!reduced &&
        Array.from({ length: count }, (_, i) => (
          <circle key={i} r={2.6} className={i < failing ? styles.particleError : styles.particle}>
            <animateMotion dur={`${DURATION_S}s`} begin={`${-(i * DURATION_S) / count}s`} repeatCount="indefinite" path={path} />
          </circle>
        ))}
      {selected && data?.editable && (
        <EdgeLabelRenderer>
          <button
            type="button"
            className={`${styles.edgeDelete} nodrag nopan`}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY + (rps > 0 ? 34 : 0)}px)` }}
            aria-label={`Disconnect ${data.fromLabel} → ${data.toLabel}`}
            title="Disconnect (Delete)"
            onClick={() => disconnect(source, target, data.fromLabel, data.toLabel)}
          >
            <X size={14} aria-hidden />
          </button>
        </EdgeLabelRenderer>
      )}
      {data?.cut && (
        <EdgeLabelRenderer>
          <div
            className={`${styles.edgeLabel} ${styles.edgeFail}`}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            ✕ Cut
          </div>
        </EdgeLabelRenderer>
      )}
      {rps > 0 && (
        <EdgeLabelRenderer>
          <div
            className={styles.edgeLabel}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {compact(rps)}
            {/* Replication edges carry the replica's share of reads, not "write" traffic. */}
            {data?.kind !== "replication" && data?.traffic !== "all" ? ` ${data?.traffic}` : ""}
            {errorShare > 0.01 && <span className={styles.edgeFail}> {Math.round(errorShare * 100)}% fail</span>}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const TrafficEdge = memo(TrafficEdgeImpl);
