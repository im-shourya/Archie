import {
  applyBatch,
  CATALOG,
  effectiveProps,
  emptyGraph,
  PRESETS,
  type ArchNode,
  type Graph,
  type NodeKind,
  type NodeProps,
} from "../graph";
import { atPeak, sloChecks } from "../interview/checks";
import type { SloCheck } from "../interview";
import { DATASTORE_KINDS } from "../sim/model";
import { solve } from "../sim/solve";
import type { Challenge } from "./types";

export type ChallengeCheck = Omit<SloCheck, "id"> & { id: SloCheck["id"] | "kept" };

/** The broken design at its peak traffic. Throws if the bank is invalid (caught by tests). */
export function buildChallenge(challenge: Challenge): Graph {
  const result = applyBatch(emptyGraph(), challenge.start);
  if (!result.ok) throw new Error(`challenge ${challenge.id}: ${result.errors.map((e) => e.message).join("; ")}`);
  return atPeak(result.graph, challenge);
}

/**
 * The six SLO checks, plus one that the board is still the system in the brief: otherwise deleting
 * the database or typing in a huge capacity would pass everything else.
 */
export function gradeChallenge(graph: Graph, challenge: Challenge): ChallengeCheck[] {
  const broken = findShortcut(graph, challenge);
  return [
    ...sloChecks(graph, challenge),
    {
      id: "kept",
      label: "Original system kept",
      pass: broken === null,
      actual: broken?.reason ?? "nothing removed or bypassed",
      nodeIds: broken?.nodeId ? [broken.nodeId] : [],
    },
  ];
}

/** What each part is sent when nothing is overloaded, so this judges the wiring and not the size. */
function traffic(graph: Graph) {
  const nodes = graph.nodes.map((n) => ({
    ...n,
    props: { ...n.props, replicas: 1000, ...(n.props.shards ? { shards: 256 } : {}) },
  }));
  return solve({ ...graph, nodes }).prop.arrivals;
}

interface Shortcut {
  reason: string;
  nodeId?: string;
}

function findShortcut(graph: Graph, challenge: Challenge): Shortcut | null {
  const start = buildChallenge(challenge);
  const startById = new Map(start.nodes.map((n) => [n.id, n]));
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  for (const id of challenge.keep) {
    const before = startById.get(id)!;
    const now = byId.get(id);
    if (!now) return { reason: `${before.label} was removed` };
    if (now.kind !== before.kind) return { reason: `${before.label} was replaced`, nodeId: id };
    if (now.status === "down") return { reason: `${now.label} is down`, nodeId: id };
  }

  for (const node of graph.nodes) {
    const changed = improvedNumber(node, startById.get(node.id));
    if (changed) return { reason: `${node.label}: ${changed} changed by hand`, nodeId: node.id };
  }

  const wanted = traffic(start);
  const arrivals = traffic(atPeak(graph, challenge));
  for (const id of challenge.keep) {
    const node = byId.get(id)!;
    if (node.kind === "client") continue;
    const want = wanted.get(id)!;
    const got = arrivals.get(id)!;
    // shortcut: reads may shrink a lot behind caches, so sending only part of them to a dead end
    // passes. Compare read paths too if people do that.
    const lostReads = want.read > 0 && got.read < want.read * 0.001;
    const lostWrites = want.write > 0 && got.write < want.write * (DATASTORE_KINDS.has(node.kind) ? 0.9 : 0.01);
    if (lostReads || lostWrites) return { reason: `${node.label} gets too few ${lostReads ? "reads" : "writes"}`, nodeId: id };
  }
  return null;
}

const HIGHER = { capacityRps: "capacity", readCapacity: "read capacity", writeCapacity: "write capacity", hitRate: "hit rate" } as const;
const LOWER = { latencyMs: "latency", costPerReplica: "cost", slowFactor: "slowdown", faultRate: "failure rate" } as const;

/** The first number better than the part came with, by name. Real products may use their own. */
function improvedNumber(node: ArchNode, before: ArchNode | undefined): string | null {
  const now = effectiveProps(node);
  const better = (kind: NodeKind, props: Partial<NodeProps>): string | null => {
    const base = effectiveProps({ kind, props: { replicas: 1, ...props } });
    for (const [key, name] of Object.entries(HIGHER) as [keyof typeof HIGHER, string][]) if (now[key] > base[key]) return name;
    for (const [key, name] of Object.entries(LOWER) as [keyof typeof LOWER, string][]) if (now[key] < base[key]) return name;
    return null;
  };
  // A third party runs its own servers: more "replicas" of it are free and not yours to add.
  if (node.kind === "external" && now.replicas > (before?.props.replicas ?? 1)) return "replicas";
  if (before && before.kind === node.kind) return better(node.kind, before.props);
  const plain = better(node.kind, CATALOG[node.kind].initialProps);
  if (!plain) return null;
  return PRESETS.some((p) => p.kind === node.kind && !better(p.kind, { ...CATALOG[p.kind].initialProps, ...p.props })) ? null : plain;
}
