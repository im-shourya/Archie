import { effectiveProps, type ArchEdge } from "../graph";
import { canServe, DATASTORE_KINDS, eligibleEdges, linkUp, type Model } from "./model";
import type { RequestClass } from "./types";

/**
 * What a compute node calls for one request class (docs/10 · fan-out and cache-aside).
 * Shared by propagation, reliability and Monte Carlo so all three agree.
 */
export interface FanOutPlan {
  /** Caches consulted first (reads, cache-aside only). Down caches are skipped. */
  caches: ArchEdge[];
  /** Datastores consulted on a cache miss (reads) or always (writes / no cache). */
  stores: ArchEdge[];
  /** Every other dependency, always called. */
  others: ArchEdge[];
  /** Combined hit rate of the up caches: 1 − Π(1 − hᵢ). */
  hitRate: number;
  cacheAside: boolean;
}

const FALLBACK_STORE_KINDS = new Set(["search", "external", "objectstore"]);

/** Memoized per run: Monte Carlo asks for the same plan thousands of times. */
function memo<T>(model: Model, key: string, compute: () => T): T {
  if (model.memo.has(key)) return model.memo.get(key) as T;
  const value = compute();
  model.memo.set(key, value);
  return value;
}

export function fanOutPlan(model: Model, id: string, cls: RequestClass): FanOutPlan {
  return memo(model, `plan|${id}|${cls}`, () => computePlan(model, id, cls));
}

function computePlan(model: Model, id: string, cls: RequestClass): FanOutPlan {
  const node = model.byId.get(id)!;
  const deps = eligibleEdges(model, id, cls);
  // A cache with something behind it is read-through: hits stop here, misses and writes pass on.
  if (node.kind === "cache") {
    const hitRate = cls === "read" ? effectiveProps(node).hitRate : 0;
    return { caches: [], stores: deps, others: [], hitRate, cacheAside: false };
  }
  const kindOf = (e: ArchEdge) => model.byId.get(e.to)!.kind;
  const direct = new Set(deps.map((e) => e.to));
  // A cache is inline for this class when it forwards somewhere the caller does not call itself.
  const inline = (e: ArchEdge) => {
    const next = eligibleEdges(model, e.to, cls);
    return next.length > 0 && next.every((n) => !direct.has(n.to));
  };
  const aside = (e: ArchEdge) => kindOf(e) === "cache" && !inline(e);
  // Cache-aside applies when the node talks to at least one aside cache and one backing store: its
  // databases, or without any, the slower things a cache commonly sits beside.
  const allDeps = [...eligibleEdges(model, id, "read"), ...eligibleEdges(model, id, "write")];
  const backing = allDeps.some((e) => DATASTORE_KINDS.has(kindOf(e))) ? DATASTORE_KINDS : FALLBACK_STORE_KINDS;
  const cacheAside = allDeps.some(aside) && allDeps.some((e) => backing.has(kindOf(e)));

  if (!cacheAside) return { caches: [], stores: [], others: deps, hitRate: 0, cacheAside: false };

  const caches = cls === "read" ? deps.filter((e) => aside(e) && linkUp(model, e)) : [];
  const stores = deps.filter((e) => backing.has(kindOf(e)));
  // Aside caches only ever see reads; down ones are simply not called.
  const others = deps.filter((e) => !aside(e) && !backing.has(kindOf(e)));
  const miss = caches.reduce((m, e) => m * (1 - effectiveProps(model.byId.get(e.to)!).hitRate), 1);
  return { caches, stores, others, hitRate: caches.length > 0 ? 1 - miss : 0, cacheAside: true };
}

export interface RoutingTargets {
  eligible: ArchEdge[];
  targets: { edge: ArchEdge; share: number }[];
}

/** Routing split: healthy eligible edges with their normalized weights. Memoized per run. */
export function routingTargets(model: Model, id: string, cls: RequestClass): RoutingTargets {
  return memo(model, `route|${id}|${cls}`, () => {
    const eligible = eligibleEdges(model, id, cls);
    const healthy = eligible.filter((e) => !e.cut && canServe(model, e.to, cls));
    const total = healthy.reduce((s, e) => s + (e.weight ?? 1), 0);
    return { eligible, targets: healthy.map((edge) => ({ edge, share: (edge.weight ?? 1) / total })) };
  });
}
