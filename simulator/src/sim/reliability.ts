import { effectiveProps, type ArchEdge } from "../graph";
import { isUp, ROUTING_KINDS, type Model } from "./model";
import { fanOutPlan, routingTargets } from "./plan";
import { samplingMean } from "./queueing";
import type { Propagation } from "./propagate";
import type { RequestClass } from "./types";

/**
 * Exact request failure probabilities (docs/09 §Aggregates). A request fails if any node it
 * touches drops it (saturation, e) or is down, or a routing step has no healthy target.
 * Async calls only need the enqueue to succeed.
 */
/** Share of calls an open circuit breaker still lets through, to see if the dependency is back. */
export const BREAKER_PROBE = 0.05;

export interface Reliability {
  /** P(fail) for one attempt along `edge`: the dependency fails or the timeout passes. */
  attemptFail(edge: ArchEdge, cls: RequestClass): number;
  /** P(fail) for a request of `cls` sent along `edge`, after retries and the breaker. */
  edgeFail(edge: ArchEdge, cls: RequestClass): number;
  /** P(fail) for a request of `cls` arriving at node `id`. */
  nodeFail(id: string, cls: RequestClass): number;
}

export function reliability(model: Model, prop: Propagation): Reliability {
  const memo = new Map<string, number>();
  const err = (id: string) => prop.queueing.get(id)?.errorRate ?? 0;

  function enqueueFail(target: string): number {
    return isUp(model, target) ? err(target) : 1;
  }

  function reachFail(target: string, cls: RequestClass): number {
    const cluster = model.clusters.get(target);
    if (!cluster) return nodeFail(target, cls);
    if (cls === "write") return cluster.writer ? nodeFail(cluster.writer, cls) : 1;
    if (cluster.pool.length === 0) return 1;
    return cluster.pool.reduce((s, m) => s + nodeFail(m, cls), 0) / cluster.pool.length;
  }

  // Mean time of a whole downstream call, for timeouts.
  // shortcut: ignores nested timeouts and retries, and treats the total as exponential.
  const means = new Map<string, number>();
  function nodeMean(id: string, cls: RequestClass): number {
    const key = `${id}|${cls}`;
    const cached = means.get(key);
    if (cached !== undefined) return cached;
    means.set(key, 0); // guards against cycles
    const node = model.byId.get(id)!;
    if (node.status === "down") return 0;
    let ms = samplingMean(node, prop.queueing.get(id)!);
    if (ROUTING_KINDS.has(node.kind) || node.kind === "cdn") {
      const miss = node.kind === "cdn" && cls === "read" ? 1 - effectiveProps(node).hitRate : 1;
      for (const t of routingTargets(model, id, cls).targets) ms += miss * t.share * callMean(t.edge, cls);
    } else if (node.kind !== "queue") {
      const plan = fanOutPlan(model, id, cls);
      for (const e of [...plan.caches, ...plan.others]) ms += callMean(e, cls);
      for (const e of plan.stores) ms += (1 - plan.hitRate) * callMean(e, cls);
    }
    means.set(key, ms);
    return ms;
  }

  function callMean(edge: ArchEdge, cls: RequestClass): number {
    if (edge.cut) return 0;
    if (edge.kind === "async") return samplingMean(model.byId.get(edge.to)!, prop.queueing.get(edge.to)!);
    const cluster = model.clusters.get(edge.to);
    if (!cluster) return nodeMean(edge.to, cls);
    if (cls === "write") return cluster.writer ? nodeMean(cluster.writer, cls) : 0;
    return cluster.pool.reduce((s, m) => s + nodeMean(m, cls), 0) / Math.max(1, cluster.pool.length);
  }

  function attemptFail(edge: ArchEdge, cls: RequestClass): number {
    if (edge.cut) return 1;
    if (edge.kind === "replication") return nodeFail(edge.to, cls);
    const fail = edge.kind === "async" ? enqueueFail(edge.to) : reachFail(edge.to, cls);
    if (edge.timeoutMs === undefined) return fail;
    const mean = callMean(edge, cls);
    const late = mean > 0 ? Math.exp(-edge.timeoutMs / mean) : 0;
    return 1 - (1 - fail) * (1 - late);
  }

  function edgeFail(edge: ArchEdge, cls: RequestClass): number {
    const p = attemptFail(edge, cls);
    const open = prop.open.has(`${edge.id}|${cls}`);
    if (!open && !edge.retries) return p;
    const success = 1 - p ** ((edge.retries ?? 0) + 1);
    if (!open) return 1 - success;
    const rejected = edge.breaker === "fallback" ? 1 - BREAKER_PROBE : 0;
    return 1 - (BREAKER_PROBE * success + rejected);
  }

  function nodeFail(id: string, cls: RequestClass): number {
    const key = `${id}|${cls}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    memo.set(key, 1); // guards against cycles; overwritten below
    const node = model.byId.get(id)!;
    let result: number;
    if (node.status === "down") {
      result = 1;
    } else {
      const stays = 1 - err(id);
      let success: number;
      if (ROUTING_KINDS.has(node.kind) || node.kind === "cdn") {
        const { eligible, targets } = routingTargets(model, id, cls);
        if (eligible.length === 0) success = 1;
        else if (targets.length === 0) success = 0;
        else success = targets.reduce((s, t) => s + t.share * (1 - edgeFail(t.edge, cls)), 0);
        if (node.kind === "cdn" && cls === "read") {
          const h = effectiveProps(node).hitRate;
          success = h + (1 - h) * (eligible.length === 0 ? 1 : success);
        }
      } else if (node.kind === "queue") {
        success = 1;
      } else {
        const plan = fanOutPlan(model, id, cls);
        const all = (edges: ArchEdge[]) => edges.reduce((s, e) => s * (1 - edgeFail(e, cls)), 1);
        const stores = plan.stores.length > 0 ? all(plan.stores) : 1;
        success = all(plan.caches) * (plan.hitRate + (1 - plan.hitRate) * stores) * all(plan.others);
      }
      result = 1 - stays * success;
    }
    memo.set(key, result);
    return result;
  }

  return { attemptFail, edgeFail, nodeFail };
}
