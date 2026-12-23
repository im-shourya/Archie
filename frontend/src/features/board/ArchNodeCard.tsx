"use client";

import { memo, useState } from "react";
import { Handle, NodeToolbar, Position, type Node, type NodeProps } from "@xyflow/react";
import { ShieldWarning, X } from "@phosphor-icons/react/dist/ssr";
import { CATALOG, FAMILY, FOLDER_RADIUS, folderFlap, type ArchNode, type NodeMetrics } from "@archie/simulator";
import { BrandLogo } from "@/components/icons/BrandLogo";
import { brandFor } from "@/components/icons/brands";
import { KindIcon } from "@/components/icons/KindIcon";
import { compact } from "@/lib/format";
import { useBoardStore } from "../store/board.store";
import { NODE_HEIGHT, NODE_WIDTH } from "./layout";
import styles from "./board.module.css";

export type ArchFlowNode = Node<
  { node: ArchNode; pulseKey: number | null; metrics: NodeMetrics | null; bottleneck: boolean; vertical: boolean; callout: "top" | "bottom" | null; spof: boolean; editable: boolean },
  "arch"
>;

const STATUS_LABEL: Record<NodeMetrics["status"], string> = {
  healthy: "healthy",
  warm: "warm",
  hot: "hot",
  saturated: "saturated",
  down: "down",
  idle: "idle",
};

/** The same states in plain words, shown on the card so load is never colour alone. */
const STATUS_WORD: Record<NodeMetrics["status"], string> = {
  healthy: "Healthy",
  warm: "Busy",
  hot: "Very busy",
  saturated: "Overloaded",
  down: "Down",
  idle: "Idle",
};

const FLAP = folderFlap(NODE_WIDTH, NODE_HEIGHT);
const OUTLINE = (() => {
  const [w, h, r] = [NODE_WIDTH, NODE_HEIGHT, FOLDER_RADIUS];
  const arc = `a${r} ${r} 0 0 1`;
  return `M${r} 0H${w - r}${arc} ${r} ${r}V${h - r}${arc} ${-r} ${r}H${r}${arc} ${-r} ${-r}V${r}${arc} ${r} ${-r}Z`;
})();

function details(node: ArchNode): string[] {
  const parts: string[] = [];
  if (node.kind === "sql" && node.props.role) parts.push(node.props.role);
  if ((node.props.shards ?? 1) > 1) parts.push(`${node.props.shards} shards`);
  if (node.props.hitRate !== undefined) parts.push(`hit ${Math.round(node.props.hitRate * 100)}%`);
  if (node.props.zones) parts.push(`zone ${node.props.zones.join(" ").toUpperCase()}`);
  if ((node.props.slowFactor ?? 1) > 1) parts.push(`slowed ×${node.props.slowFactor}`);
  if (node.props.faultRate) parts.push(`fails ${Math.round(node.props.faultRate * 1000) / 10}%`);
  return parts;
}

/** The card's main number, with the small text before and after it. */
function load(node: ArchNode, m: NodeMetrics | null): { before?: string; value: string; after?: string } {
  if (!m) return { value: "" };
  if (node.kind === "client") return { value: compact(m.lambdaRead + m.lambdaWrite), after: " rps out" };
  if (m.status === "down" || m.status === "idle") return { value: m.status };
  return { before: "ρ ", value: m.rho.toFixed(2) };
}

function ArchNodeCardImpl({ data, selected }: NodeProps<ArchFlowNode>) {
  const { node, pulseKey, metrics, bottleneck, vertical, callout, spof, editable } = data;
  const [calloutOpen, setCalloutOpen] = useState(true);
  const focused = useBoardStore((s) => s.focus.includes(node.id));
  const status = node.status === "down" ? "down" : (metrics?.status ?? "idle");
  const showBar = metrics && node.kind !== "client" && status !== "down" && status !== "idle";
  const family = FAMILY[node.kind];
  const type = CATALOG[node.kind].displayName;
  const detail = details(node);
  const { before, value, after } = load(node, metrics);
  const brand = brandFor(node.label, node.kind);
  return (
    <>
      <NodeToolbar isVisible={bottleneck && !!callout && calloutOpen && !!metrics} position={callout === "bottom" ? Position.Bottom : Position.Top} offset={callout === "bottom" ? 14 : 32}>
        <div className={styles.callout} role="note" aria-label={`Bottleneck: ${node.label}`}>
          <div className={styles.calloutHead}>
            <strong>Bottleneck</strong>
            <button type="button" className={styles.calloutClose} onClick={() => setCalloutOpen(false)} aria-label="Hide bottleneck note">
              <X size={14} aria-hidden />
            </button>
          </div>
          <p>{metrics?.explanation}</p>
        </div>
      </NodeToolbar>
      <div
        key={pulseKey ?? "static"}
        className={[styles.node, selected && styles.selected, pulseKey !== null && styles.pulse].filter(Boolean).join(" ")}
        data-testid={`node-${node.id}`}
        data-status={node.status}
        data-sim={status}
        data-focus={focused || undefined}
        data-family={family}
        data-vertical={vertical || undefined}
        aria-label={`${node.label}, ${[type, ...detail].join(" · ")}, ${STATUS_LABEL[status]}${metrics && showBar ? `, utilization ${metrics.rho.toFixed(2)}` : ""}${spof ? ", single point of failure" : ""}`}
      >
        {node.props.replicas > 9 && <span className={styles.sheet2} aria-hidden />}
        {node.props.replicas > 1 && <span className={styles.sheet1} aria-hidden />}
        <span className={styles.back} aria-hidden />
        <span className={styles.flap} style={{ clipPath: `path("${FLAP}")` }} aria-hidden />
        <svg className={styles.shape} viewBox={`0 0 ${NODE_WIDTH} ${NODE_HEIGHT}`} aria-hidden>
          <path className={styles.outline} d={OUTLINE} />
        </svg>
        <Handle type="target" position={vertical ? Position.Top : Position.Left} className={editable ? styles.handleEditable : styles.handle} isConnectable={editable} />
        <span className={styles.tags}>
          <span className={styles.type}>{type}</span>
          {spof && (
            <span className={styles.spof} data-testid={`spof-${node.id}`} title="Single point of failure: losing one instance loses 5% or more of successful requests">
              <ShieldWarning size={13} aria-hidden />
              SPOF
            </span>
          )}
        </span>
        <span className={styles.glyph}>
          {brand ? <BrandLogo brand={brand} size={22} fallback={<KindIcon kind={node.kind} size={22} />} /> : <KindIcon kind={node.kind} size={22} />}
        </span>
        <span className={styles.label} data-role="label" title={node.label}>
          {node.label}
        </span>
        <span className={styles.detailRow}>
          <span className={styles.detail}>{detail.join(" · ")}</span>
          {node.props.replicas > 1 && <span className={styles.badge}>×{node.props.replicas}</span>}
        </span>
        <span className={styles.stateRow}>
          <span className={styles.load} data-testid={`load-${node.id}`}>
            {before}
            <b>{value}</b>
            {after}
          </span>
          {showBar && (
            <span className={styles.stateWord} aria-hidden>
              {STATUS_WORD[status]}
            </span>
          )}
          {node.status === "down" && <X className={styles.downMark} size={18} weight="bold" aria-hidden />}
        </span>
        {showBar && (
          <span className={styles.rhoTrack} aria-hidden>
            <span className={styles.rhoFill} style={{ width: `${Math.min(1, metrics.rho) * 100}%` }} />
          </span>
        )}
        <Handle type="source" position={vertical ? Position.Bottom : Position.Right} className={editable ? styles.handleEditable : styles.handle} isConnectable={editable} />
      </div>
    </>
  );
}

export const ArchNodeCard = memo(ArchNodeCardImpl);
