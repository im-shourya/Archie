import type { Op } from "./ops";
import type { Graph } from "./types";

/** Every injected fault on a board, in words: down, slowed, failing and cut. */
export function faultSummary(graph: Graph): string[] {
  const label = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;
  return [
    ...graph.nodes.flatMap((n) => [
      ...(n.status === "down" ? [`${n.label} down`] : []),
      ...((n.props.slowFactor ?? 1) > 1 ? [`${n.label} slowed ×${n.props.slowFactor}`] : []),
      ...(n.props.faultRate ? [`${n.label} failing ${Math.round(n.props.faultRate * 1000) / 10}%`] : []),
    ]),
    ...graph.edges.filter((e) => e.cut).map((e) => `${label(e.from)} → ${label(e.to)} cut`),
    ...(graph.downZones ?? []).map((z) => `zone ${z.toUpperCase()} down`),
  ];
}

export const hasFaults = (graph: Graph): boolean => faultSummary(graph).length > 0;

/** The ops that put a faulted board back. */
export function clearFaultOps(graph: Graph): Op[] {
  return [
    ...graph.nodes.flatMap((n): Op[] => [
      ...(n.status === "down" ? [{ type: "recover", id: n.id } as const] : []),
      ...(n.props.slowFactor !== undefined || n.props.faultRate !== undefined
        ? [{ type: "updateNode", id: n.id, props: { slowFactor: null, faultRate: null } } as const]
        : []),
    ]),
    ...graph.edges.filter((e) => e.cut).map((e): Op => ({ type: "updateEdge", from: e.from, to: e.to, cut: false })),
    ...(graph.downZones ?? []).map((zone): Op => ({ type: "recoverZone", zone })),
  ];
}
