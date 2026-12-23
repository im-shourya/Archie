"use client";

import { forwardRef, useId, useState } from "react";
import { ArrowsLeftRight, LinkBreak } from "@phosphor-icons/react/dist/ssr";
import {
  CATALOG,
  FAMILY,
  PROP_BOUNDS,
  effectiveProps,
  type ArchEdge,
  type ArchNode,
  type Graph,
  type NumericProp,
  type Op,
  type SimResult,
  type SpofScan,
  ZONES,
} from "@archie/simulator";
import { KindIcon } from "@/components/icons/KindIcon";
import { compact, ms, opMessage, percent } from "@/lib/format";
import { useBoardStore } from "../store/board.store";
import styles from "./inspector.module.css";

/**
 * Inspector (FR-016, docs/33 Step 2). Shows the selected component's props, live metrics and
 * connections. Every edit is one op batch through the store's `apply`, so the op engine is the
 * only rulebook: bounds come from its schema, errors are its messages, and undo works for free.
 */

interface FieldSpec {
  label: string;
  /** Display value = stored value × scale (hit rate is stored 0–1, edited as %). */
  scale?: number;
  unit?: string;
}

const FIELDS: Record<NumericProp, FieldSpec> = {
  replicas: { label: "Replicas" },
  shards: { label: "Shards" },
  hitRate: { label: "Hit rate (%)", scale: 100 },
  capacityRps: { label: "Capacity per replica", unit: "rps" },
  readCapacity: { label: "Read capacity per shard", unit: "rps" },
  writeCapacity: { label: "Write capacity per shard", unit: "rps" },
  latencyMs: { label: "Latency", unit: "ms" },
  costPerReplica: { label: "Cost per replica", unit: "$/mo" },
  slowFactor: { label: "Slowed", unit: "×" },
  faultRate: { label: "Failing requests (%)", scale: 100 },
  shedAt: { label: "Shed load above (% busy)", scale: 100 },
  availability: { label: "Availability (%)", scale: 100 },
};

/** Props that reset to the catalog default when cleared (the op language's `null`). */
const NULLABLE = new Set<NumericProp>([
  "hitRate",
  "capacityRps",
  "readCapacity",
  "writeCapacity",
  "latencyMs",
  "costPerReplica",
  "shedAt",
  "availability",
]);

const TRAFFIC_LABEL = { all: "all traffic", read: "reads", write: "writes" } as const;
const REQUESTS_LABEL = { all: "all requests", read: "reads only", write: "writes only" } as const;
const DIRECTION_LABEL = { to: "Sending", from: "Receiving" } as const;

/** Bounds from the simulator's PROP_BOUNDS, the table its schemas are built from: one rulebook. */
function bounds(prop: NumericProp): { min?: number; max?: number; int: boolean } {
  const b = PROP_BOUNDS[prop];
  return { min: b.min, max: b.max, int: b.int };
}

function rangeText(prop: NumericProp): string | null {
  const { min, max } = bounds(prop);
  const scale = FIELDS[prop].scale ?? 1;
  if (min === undefined || max === undefined) return null;
  return `${(min * scale).toLocaleString("en-US")}–${(max * scale).toLocaleString("en-US")}`;
}

function stored(node: ArchNode, prop: NumericProp): number {
  const value = effectiveProps(node)[prop];
  return typeof value === "number" ? value : 0;
}

function display(value: number, scale = 1): string {
  return String(Math.round(value * scale * 1000) / 1000);
}

interface Props {
  graph: Graph;
  sim: SimResult;
  node: ArchNode;
  /** Escape outside a pending edit: hand focus back to the canvas. */
  onEscape(): void;
  /** SPOF scan of the board, for the "If this fails" line. */
  scan?: SpofScan;
}

export const Inspector = forwardRef<HTMLHeadingElement, Props>(function Inspector(
  { graph, sim, node, onEscape, scan },
  headingRef,
) {
  const apply = useBoardStore((s) => s.apply);
  const notify = useBoardStore((s) => s.notify);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const metrics = sim.nodes[node.id];
  const entry = CATALOG[node.kind];
  const label = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;

  /** Apply one batch; report success as a toast with Undo, failure inline under `field`. */
  function edit(field: string, ops: Op[], summary: string): boolean {
    const result = apply(ops, { utterance: null, source: "inspector" });
    if (!result.ok) {
      const first = result.errors[0];
      setErrors((e) => ({
        ...e,
        [field]: first ? opMessage(first.message) : "That change isn’t valid.",
      }));
      return false;
    }
    setErrors(({ [field]: _cleared, ...rest }) => rest);
    notify(summary, true);
    return true;
  }

  const incoming = graph.edges.filter((e) => e.to === node.id);
  const outgoing = graph.edges.filter((e) => e.from === node.id);
  const rpsOut = outgoing.reduce((sum, e) => sum + (sim.edges[e.id]?.rps ?? 0), 0);
  const numeric: NumericProp[] = [
    ...entry.allowedProps.filter((p): p is NumericProp => p in FIELDS),
    // Settings with no catalog default: blank until set.
    ...(node.kind === "client" ? [] : (["shedAt", "availability"] as const)),
  ];
  const down = node.status === "down";

  return (
    <section
      className={styles.inspector}
      role="region"
      aria-label="Inspector"
      data-testid="inspector"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onEscape();
        }
      }}
    >
      <header className={styles.head}>
        <span className={styles.glyph}>
          <KindIcon kind={node.kind} />
        </span>
        <div className={styles.headText}>
          <h3 id="inspector-title" ref={headingRef} tabIndex={-1} className={styles.title}>
            {node.label}
          </h3>
          <p className={styles.kind}>
            {entry.displayName} · <span data-down={down || undefined}>{down ? "down" : "up"}</span>
          </p>
        </div>
        <button
          type="button"
          className={down ? styles.button : styles.dangerButton}
          onClick={() =>
            edit(
              "status",
              [{ type: down ? "recover" : "fail", id: node.id }],
              down ? `Recovered ${node.label}` : `Took down ${node.label}`,
            )
          }
        >
          {down ? "Recover" : "Fail"}
        </button>
      </header>

      <div className={styles.fields}>
        <TextField
          key={`label-${node.id}`}
          label="Label"
          value={node.label}
          error={errors.label}
          maxLength={60}
          onCommit={(value) => {
            const next = value.trim();
            if (!next || next === node.label) return true;
            return edit(
              "label",
              [{ type: "updateNode", id: node.id, label: next }],
              `Renamed ${node.label} → ${next}`,
            );
          }}
        />

        {numeric.map((prop) => {
          const spec = FIELDS[prop];
          const value = stored(node, prop);
          const unset = (prop === "shedAt" || prop === "availability") && node.props[prop] === undefined;
          const { min, max, int } = bounds(prop);
          const scale = spec.scale ?? 1;
          return (
            <NumberField
              key={`${prop}-${node.id}`}
              label={spec.label}
              unit={spec.unit}
              value={unset ? "" : display(value, scale)}
              min={min !== undefined ? min * scale : undefined}
              max={max !== undefined ? max * scale : undefined}
              step={int ? 1 : "any"}
              range={rangeText(prop)}
              error={errors[prop]}
              onCommit={(raw) => {
                const trimmed = raw.trim();
                if (trimmed === (unset ? "" : display(value, scale))) return true;
                let next: number | null;
                if (trimmed === "") {
                  if (!NULLABLE.has(prop)) return false;
                  next = null;
                } else {
                  next = Number(trimmed) / scale;
                  if (!Number.isFinite(next)) {
                    setErrors((e) => ({ ...e, [prop]: "Enter a number." }));
                    return false;
                  }
                }
                const shown = next === null ? "default" : display(next, scale);
                return edit(
                  prop,
                  [{ type: "updateNode", id: node.id, props: { [prop]: next } }],
                  `${node.label} ${spec.label.replace(/ \(%\)$/, "").toLowerCase()} → ${shown}${spec.scale && next !== null ? "%" : ""}`,
                );
              }}
            />
          );
        })}

        {entry.allowedProps.includes("role") && (
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Role</span>
            <select
              className={styles.input}
              value={node.props.role ?? "primary"}
              onChange={(e) => {
                const role = e.currentTarget.value as "primary" | "replica";
                edit(
                  "role",
                  [{ type: "updateNode", id: node.id, props: { role } }],
                  `${node.label} role → ${role}`,
                );
              }}
            >
              <option value="primary">primary</option>
              <option value="replica">replica</option>
            </select>
          </label>
        )}

        {entry.allowedProps.includes("failover") && (
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={node.props.failover ?? false}
              onChange={(e) => {
                const failover = e.currentTarget.checked;
                edit(
                  "failover",
                  [{ type: "updateNode", id: node.id, props: { failover } }],
                  `${node.label} failover ${failover ? "on" : "off"}`,
                );
              }}
            />
            Automatic failover
          </label>
        )}
        {node.kind !== "client" && (
          <fieldset className={styles.zones}>
            <legend className={styles.fieldLabel}>Zone or region</legend>
            {ZONES.map((zone) => (
              <label key={zone} className={styles.check}>
                <input
                  type="checkbox"
                  checked={node.props.zones?.includes(zone) ?? false}
                  onChange={(e) => {
                    const on = e.currentTarget.checked;
                    const next = ZONES.filter((z) => (z === zone ? on : node.props.zones?.includes(z)));
                    edit(
                      "status",
                      [{ type: "updateNode", id: node.id, props: { zones: next.length ? next : null } }],
                      `${node.label} ${on ? "added to" : "removed from"} zone ${zone.toUpperCase()}`,
                    );
                  }}
                />
                {zone.toUpperCase()}
              </label>
            ))}
          </fieldset>
        )}
        {errors.status && (
          <p className={styles.error} role="alert">
            {errors.status}
          </p>
        )}
      </div>

      {metrics && (
        <div className={styles.group}>
          <h4 className={styles.heading}>Live</h4>
          <dl className={styles.stats}>
            <div>
              <dt>ρ</dt>
              <dd data-state={metrics.status}>
                {node.kind === "client" ? "–" : metrics.rho.toFixed(2)}
              </dd>
            </div>
            <div>
              <dt>In</dt>
              <dd>{compact(metrics.lambdaRead + metrics.lambdaWrite)} rps</dd>
            </div>
            <div>
              <dt>Out</dt>
              <dd>{compact(rpsOut)} rps</dd>
            </div>
            <div>
              <dt>Mean</dt>
              <dd>{metrics.status === "saturated" ? "saturated" : ms(metrics.meanMs)}</dd>
            </div>
          </dl>
          <p className={styles.explain}>{metrics.explanation}</p>
          {scan && node.kind !== "client" && node.status === "up" && <FailureLine scan={scan} id={node.id} />}
        </div>
      )}

      <div className={styles.group}>
        <h4 className={styles.heading} id="inspector-connections">
          Connections
        </h4>
        <ul className={styles.edges} aria-labelledby="inspector-connections">
          {[
            ...incoming.map((e) => ({ e, dir: "from" as const, other: e.from })),
            ...outgoing.map((e) => ({ e, dir: "to" as const, other: e.to })),
          ].map(({ e, dir, other }) => (
            <li key={e.id} className={styles.edge}>
              <span>
                <span className={styles.dir}>{dir}</span> {label(other)}
                <span className={styles.edgeMeta}>
                  {" "}
                  · {e.kind === "call" ? "" : `${e.kind} · `}
                  {TRAFFIC_LABEL[e.traffic]} · {compact(sim.edges[e.id]?.rps ?? 0)} rps
                </span>
              </span>
              <button
                type="button"
                className={styles.iconButton}
                aria-label={`Disconnect ${label(e.from)} → ${label(e.to)}`}
                title="Disconnect"
                onClick={() =>
                  edit(
                    "edges",
                    [{ type: "disconnect", from: e.from, to: e.to }],
                    `Disconnected ${label(e.from)} → ${label(e.to)}`,
                  )
                }
              >
                <LinkBreak size={14} aria-hidden />
              </button>
              {e.kind === "call" && (
                <CallSettings
                  edge={e}
                  name={`${label(e.from)} → ${label(e.to)}`}
                  onChange={(patch) =>
                    edit("edges", [{ type: "updateEdge", from: e.from, to: e.to, ...patch }], `Updated ${label(e.from)} → ${label(e.to)}`)
                  }
                />
              )}
            </li>
          ))}
        </ul>
        {incoming.length + outgoing.length === 0 && (
          <p className={styles.hint}>Not connected yet. Connect it below, or say “connect the API to {node.label}”.</p>
        )}
        <ConnectForm
          node={node}
          graph={graph}
          onConnect={(from, to, traffic) =>
            edit("edges", [{ type: "connect", from, to, traffic }], `Connected ${label(from)} → ${label(to)}`)
          }
        />
        {errors.edges && (
          <p className={styles.error} role="alert">
            {errors.edges}
          </p>
        )}
      </div>
    </section>
  );
});

/** Timeout, retries and circuit breaker for one call. Blank means off. */
function CallSettings({
  edge,
  name,
  onChange,
}: {
  edge: ArchEdge;
  name: string;
  onChange(patch: { timeoutMs?: number | null; retries?: number | null; breaker?: "fail" | "fallback" | null }): boolean;
}) {
  const on = edge.timeoutMs !== undefined || edge.retries !== undefined || edge.breaker !== undefined;
  const commit = (key: "timeoutMs" | "retries") => (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === String(edge[key] ?? "")) return true;
    return onChange({ [key]: trimmed === "" ? null : Number(trimmed) });
  };
  return (
    <details className={styles.policy}>
      <summary aria-label={`Timeout and retries for ${name}`}>Timeout and retries{on ? " · on" : ""}</summary>
      <div className={styles.fields}>
        <NumberField
          label="Timeout"
          unit="ms"
          value={String(edge.timeoutMs ?? "")}
          min={1}
          max={60_000}
          step="any"
          range="1 to 60,000"
          onCommit={commit("timeoutMs")}
        />
        <NumberField label="Retries" value={String(edge.retries ?? "")} min={0} max={5} step={1} range="0 to 5" onCommit={commit("retries")} />
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Circuit breaker</span>
          <select
            className={styles.input}
            value={edge.breaker ?? ""}
            onChange={(e) => onChange({ breaker: (e.currentTarget.value || null) as "fail" | "fallback" | null })}
          >
            <option value="">Off</option>
            <option value="fail">Reject calls</option>
            <option value="fallback">Use a fallback</option>
          </select>
        </label>
      </div>
    </details>
  );
}

/** "If one instance fails: success 96.3% → 54.5%" (docs/design §5.8). Only SPOFs are listed by the scan. */
function FailureLine({ scan, id }: { scan: SpofScan; id: string }) {
  const spof = scan.spofs.find((s) => s.id === id);
  return (
    <p className={styles.failure} data-spof={spof ? true : undefined}>
      If one instance fails:{" "}
      {spof ? (
        <>
          success {percent(scan.baseline)} → {percent(spof.successRate)}
        </>
      ) : (
        <>success stays near {percent(scan.baseline)}</>
      )}
    </p>
  );
}

/** Commit on Enter or blur; Escape reverts. `onCommit` returns false to keep the draft (invalid). */
function useDraft(value: string, onCommit: (value: string) => boolean) {
  const [draft, setDraft] = useState(value);
  // Follow outside changes (a commit, undo, a voice command) without remounting, so focus stays.
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setDraft(value);
  }
  return {
    value: draft,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setDraft(e.currentTarget.value),
    onBlur: () => void onCommit(draft),
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        onCommit(e.currentTarget.value);
      } else if (e.key === "Escape" && draft !== value) {
        // Revert only; a second Escape leaves the Inspector.
        e.stopPropagation();
        setDraft(value);
      }
    },
  };
}

function TextField(props: {
  label: string;
  value: string;
  error?: string;
  maxLength: number;
  onCommit(v: string): boolean;
}) {
  const draft = useDraft(props.value, props.onCommit);
  const errorId = useId();
  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>{props.label}</span>
      <input
        className={styles.input}
        type="text"
        maxLength={props.maxLength}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? errorId : undefined}
        {...draft}
      />
      {props.error && (
        <span id={errorId} className={styles.error} role="alert">
          {props.error}
        </span>
      )}
    </label>
  );
}

function NumberField(props: {
  label: string;
  unit?: string;
  value: string;
  min?: number;
  max?: number;
  step: number | "any";
  range: string | null;
  error?: string;
  onCommit(v: string): boolean;
}) {
  const draft = useDraft(props.value, props.onCommit);
  const errorId = useId();
  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>
        {props.label}
        {props.unit && <span className={styles.unit}> · {props.unit}</span>}
      </span>
      <input
        className={styles.input}
        type="number"
        inputMode="decimal"
        min={props.min}
        max={props.max}
        step={props.step}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? errorId : undefined}
        {...draft}
      />
      {props.error && (
        <span id={errorId} className={styles.error} role="alert">
          {props.error}
          {props.range ? ` Allowed: ${props.range}.` : ""}
        </span>
      )}
    </label>
  );
}

type Traffic = "all" | "read" | "write";

/** Kinds that sit at the front of a system and pass traffic on. */
const ENTRY_KINDS = new Set<ArchNode["kind"]>(["client", "cdn", "lb", "gateway"]);
/** Likely targets first: what a component usually sends to, and what usually sends to it. */
const DOWNSTREAM_ORDER: ArchNode["kind"][] = ["cache", "sql", "nosql", "queue", "service", "worker", "search", "objectstore", "external", "lb", "gateway", "cdn", "client"];
const UPSTREAM_ORDER: ArchNode["kind"][] = ["service", "worker", "gateway", "lb", "cdn", "client", "queue", "cache", "sql", "nosql", "search", "objectstore", "external"];

/**
 * Connect by hand (no AI): pick a direction, the other component and the traffic it carries.
 * The edit goes through `edit`, so invalid edges (a loop of synchronous calls) show inline and
 * every connection can be undone.
 */
export function ConnectForm({
  node,
  graph,
  onConnect,
}: {
  node: ArchNode;
  graph: Graph;
  onConnect(from: string, to: string, traffic: Traffic): boolean;
}) {
  // Entry points send traffic on; anything else that nothing calls yet most likely receives it.
  const entry = ENTRY_KINDS.has(node.kind) || graph.edges.some((e) => e.to === node.id);
  const [direction, setDirection] = useState<"to" | "from">(entry ? "to" : "from");
  const [traffic, setTraffic] = useState<Traffic>("all");
  const linked = new Set(
    graph.edges.flatMap((e) => (direction === "to" ? (e.from === node.id ? [e.to] : []) : e.to === node.id ? [e.from] : [])),
  );
  const order = direction === "to" ? DOWNSTREAM_ORDER : UPSTREAM_ORDER;
  const options = graph.nodes
    .filter((n) => n.id !== node.id && !linked.has(n.id) && !(direction === "to" && n.kind === "client"))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const [target, setTarget] = useState("");
  const chosen = options.some((n) => n.id === target) ? target : (options[0]?.id ?? "");
  if (graph.nodes.length < 2) return null;

  const full = "Already connected to everything";
  const picked = options.find((n) => n.id === chosen);
  const self = (
    <span key="self" className={styles.self} data-family={FAMILY[node.kind]}>
      {node.label}
    </span>
  );
  const other = (
    <span key="other" className={styles.pick} data-family={picked && FAMILY[picked.kind]} data-text={picked?.label ?? full}>
      <select
        aria-label="Component"
        value={chosen}
        onChange={(e) => setTarget(e.currentTarget.value)}
        disabled={options.length === 0}
      >
        {options.length === 0 && <option value="">{full}</option>}
        {options.map((n) => (
          <option key={n.id} value={n.id}>
            {n.label}
          </option>
        ))}
      </select>
    </span>
  );
  const [sender, receiver] = direction === "to" ? [self, other] : [other, self];

  return (
    <form
      className={styles.connect}
      aria-label={`Connect ${node.label}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!chosen) return;
        const [from, to] = direction === "to" ? [node.id, chosen] : [chosen, node.id];
        if (onConnect(from, to, traffic)) setTarget("");
      }}
    >
      {/* Outside the sentence so it never moves (or loses focus) when the two ends swap. */}
      <span className={styles.swap} data-text={DIRECTION_LABEL[direction]}>
        <ArrowsLeftRight size={14} weight="bold" aria-hidden />
        <select aria-label="Direction" value={direction} onChange={(e) => setDirection(e.currentTarget.value as "to" | "from")}>
          <option value="to">{DIRECTION_LABEL.to}</option>
          <option value="from">{DIRECTION_LABEL.from}</option>
        </select>
      </span>
      <div className={styles.sentence}>
        {sender}
        <span key="traffic" className={styles.phrase}>
          sends
          <span className={styles.pick} data-text={REQUESTS_LABEL[traffic]}>
            <select aria-label="Traffic" value={traffic} onChange={(e) => setTraffic(e.currentTarget.value as Traffic)}>
              <option value="all">{REQUESTS_LABEL.all}</option>
              <option value="read">{REQUESTS_LABEL.read}</option>
              <option value="write">{REQUESTS_LABEL.write}</option>
            </select>
          </span>
        </span>
        <span key="to" className={styles.phrase}>
          to
          {receiver}
        </span>
      </div>
      <button type="submit" className={styles.submit} disabled={!chosen}>
        Connect
      </button>
    </form>
  );
}
