"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "@phosphor-icons/react/dist/ssr";
import { clearFaultOps, faultSummary, MAX_OPS_PER_BATCH, ZONES, type Graph, type Op } from "@archie/simulator";
import { useBoardStore } from "../store/board.store";
import board from "../board/board.module.css";
import styles from "./chaos.module.css";

/**
 * Break things on purpose: kill, slow or fail a component, cut a connection. Each control is one
 * validated op, so Undo, History and replay all cover it.
 */

const SLOW = [1, 2, 5, 10];
const FAIL = [0, 0.01, 0.1, 0.5];

export function ChaosPanel({ graph }: { graph: Graph }) {
  const apply = useBoardStore((s) => s.apply);
  const notify = useBoardStore((s) => s.notify);
  const close = useBoardStore((s) => s.setChaosOpen);
  const heading = useRef<HTMLHeadingElement>(null);
  const [nodeId, setNodeId] = useState("");
  const [edgeId, setEdgeId] = useState("");
  useEffect(() => heading.current?.focus(), []);

  const targets = graph.nodes.filter((n) => n.kind !== "client");
  const node = targets.find((n) => n.id === nodeId) ?? targets[0];
  const edge = graph.edges.find((e) => e.id === edgeId) ?? graph.edges[0];
  const label = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;
  const faults = faultSummary(graph);
  const used = ZONES.filter((z) => graph.nodes.some((n) => n.props.zones?.includes(z)) || graph.downZones?.includes(z));

  function run(ops: Op[]) {
    const result = apply(ops, { utterance: null, source: "inspector" });
    if (!result.ok) notify(result.errors[0]?.message ?? "Couldn’t do that.", false);
  }

  function clearAll() {
    const ops = clearFaultOps(graph);
    for (let i = 0; i < ops.length; i += MAX_OPS_PER_BATCH) run(ops.slice(i, i + MAX_OPS_PER_BATCH));
  }

  return (
    <section className={styles.chaos} aria-labelledby="chaos-title">
      <div className={styles.head}>
        <h3 id="chaos-title" ref={heading} tabIndex={-1} className={styles.title}>
          Chaos
        </h3>
        <button type="button" className={board.iconButton} aria-label="Close chaos" onClick={() => close(false)}>
          <X size={16} aria-hidden />
        </button>
      </div>

      {node ? (
        <fieldset className={styles.group}>
          <legend>Component</legend>
          <label>
            Which
            <select value={node.id} onChange={(e) => setNodeId(e.target.value)}>
              {targets.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Slowed
            <select
              value={node.props.slowFactor ?? 1}
              onChange={(e) => {
                const by = Number(e.target.value);
                run([{ type: "updateNode", id: node.id, props: { slowFactor: by === 1 ? null : by } }]);
              }}
            >
              {SLOW.map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? "Normal speed" : `×${n} slower`}
                </option>
              ))}
            </select>
          </label>
          <label>
            Failing
            <select
              value={node.props.faultRate ?? 0}
              onChange={(e) => {
                const rate = Number(e.target.value);
                run([{ type: "updateNode", id: node.id, props: { faultRate: rate === 0 ? null : rate } }]);
              }}
            >
              {FAIL.map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? "No errors" : `${n * 100}% of requests`}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={styles.button}
            onClick={() => run([{ type: node.status === "down" ? "recover" : "fail", id: node.id }])}
          >
            {node.status === "down" ? `Bring back ${node.label}` : `Kill ${node.label}`}
          </button>
        </fieldset>
      ) : (
        <p className={styles.hint}>Add a component first.</p>
      )}

      {edge && (
        <fieldset className={styles.group}>
          <legend>Connection</legend>
          <label>
            Which
            <select aria-label="Which connection" value={edge.id} onChange={(e) => setEdgeId(e.target.value)}>
              {graph.edges.map((e) => (
                <option key={e.id} value={e.id}>
                  {label(e.from)} → {label(e.to)}
                  {e.cut ? " (cut)" : ""}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={styles.button}
            onClick={() => run([{ type: "updateEdge", from: edge.from, to: edge.to, cut: !edge.cut }])}
          >
            {edge.cut ? "Reconnect" : "Cut connection"}
          </button>
        </fieldset>
      )}

      <fieldset className={styles.group}>
        <legend>Zone or region</legend>
        {used.length === 0 ? (
          <p className={styles.hint}>
            No component has a zone yet. Select one and tick the zones it runs in under “Zone or region” in the Inspector.
          </p>
        ) : (
          used.map((zone) => {
            const down = graph.downZones?.includes(zone) ?? false;
            return (
              <button
                key={zone}
                type="button"
                className={styles.button}
                onClick={() => run([{ type: down ? "recoverZone" : "failZone", zone }])}
              >
                {down ? "Restore" : "Kill"} zone {zone.toUpperCase()}
              </button>
            );
          })
        )}
        <p className={styles.hint}>A zone failure only removes what runs there. Latency between regions isn’t modelled.</p>
      </fieldset>

      <p className={styles.hint} aria-live="polite">
        {faults.length === 0 ? "Nothing is broken." : faults.join(", ")}
      </p>
      <button type="button" className={styles.button} disabled={faults.length === 0} onClick={clearAll}>
        Clear all faults
      </button>
    </section>
  );
}
