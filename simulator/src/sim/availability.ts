import { ZONES, type ArchNode, type Graph, type NodeKind, type Zone } from "../graph";
import { successRate } from "./spof";

/**
 * A rough availability estimate. Failure units are each component (all its instances at once) and
 * each zone in use. "Nothing fails", every single failure and every pair are weighed by the success
 * rate that would remain; anything rarer counts as down, so the result errs low. Surviving copies
 * are assumed to carry the load.
 */

/** Per-instance teaching estimates; managed building blocks get a nine more. */
const STURDY: ReadonlySet<NodeKind> = new Set(["lb", "gateway", "cdn", "queue", "objectstore"]);
export const defaultAvailability = (kind: NodeKind) => (STURDY.has(kind) ? 0.9999 : 0.999);
export const ZONE_AVAILABILITY = 0.9999;
/** Above this many units, pairs cost too many runs to try on every edit. */
export const MAX_PAIR_UNITS = 40;
const MINUTES_PER_MONTH = 43_800;

export interface Availability {
  availability: number;
  downtimeMinutes: number;
  /** The healthy board already misses 99% success, which this figure doesn't count. */
  overloaded: boolean;
  zones: number;
}

type Unit = { chance: number } & ({ node: ArchNode } | { zone: Zone });

/** The board as designed: nothing down, slowed, failing or cut. */
function healthy(graph: Graph): Graph {
  const { downZones: _down, ...rest } = graph;
  return {
    ...rest,
    nodes: graph.nodes.map((n) => {
      const { slowFactor: _slow, faultRate: _rate, ...props } = n.props;
      return { ...n, props, status: "up" as const };
    }),
    edges: graph.edges.map(({ cut: _cut, ...e }) => e),
  };
}

function failing(graph: Graph, units: Unit[]): Graph {
  const nodes = new Set(units.flatMap((u) => ("node" in u ? [u.node.id] : [])));
  const zones = units.flatMap((u) => ("zone" in u ? [u.zone] : []));
  return {
    ...graph,
    nodes: graph.nodes.map((n) => (nodes.has(n.id) ? { ...n, status: "down" as const } : n)),
    ...(zones.length > 0 ? { downZones: zones } : {}),
  };
}

/** Null when there is nothing to estimate: no users, or nothing behind them. */
export function availability(input: Graph): Availability | null {
  const graph = healthy(input);
  const parts = graph.nodes.filter((n) => n.kind !== "client");
  if (parts.length === 0 || parts.length === graph.nodes.length) return null;
  const base = successRate(graph);
  const zones = ZONES.filter((z) => parts.some((n) => n.props.zones?.includes(z)));
  const units: Unit[] = [
    ...parts.map((node) => {
      const a = node.props.availability ?? defaultAvailability(node.kind);
      return { node, chance: (1 - a) ** node.props.replicas };
    }),
    ...zones.map((zone) => ({ zone, chance: 1 - ZONE_AVAILABILITY })),
  ];

  const none = units.reduce((p, u) => p * (1 - u.chance), 1);
  const weight = (failed: Unit[]) => (base > 0 ? Math.min(1, successRate(failing(graph, failed)) / base) : 0);
  const odds = units.map((u) => u.chance / (1 - u.chance));
  let total = base > 0 ? none : 0;
  for (let i = 0; i < units.length; i++) {
    total += none * odds[i]! * weight([units[i]!]);
    if (units.length > MAX_PAIR_UNITS) continue;
    for (let j = i + 1; j < units.length; j++) total += none * odds[i]! * odds[j]! * weight([units[i]!, units[j]!]);
  }
  return {
    availability: total,
    downtimeMinutes: (1 - total) * MINUTES_PER_MONTH,
    overloaded: base < 0.99,
    zones: zones.length,
  };
}
