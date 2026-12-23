import type { Graph } from "../graph";
import { buildModel } from "./model";
import { propagate } from "./propagate";
import type { Load } from "./queueing";
import { BREAKER_PROBE, reliability } from "./reliability";
import type { RequestClass } from "./types";

/**
 * Model, traffic and failure chances in one place. Retries add load, load raises failure and
 * failure causes more retries, so boards that use them are solved in rounds until nothing moves.
 * An open breaker stays open for the whole solve; real ones open and close over time.
 */

export const BREAKER_THRESHOLD = 0.5;
const MAX_ROUNDS = 50;
const CLASSES: RequestClass[] = ["read", "write"];

/** Attempts per request when each fails with chance p: 1 + p + … + p^retries. */
const attempts = (p: number, retries: number) => (p >= 1 ? retries + 1 : (1 - p ** (retries + 1)) / (1 - p));

export function solve(graph: Graph) {
  const model = buildModel(graph);
  const open = new Set<string>();
  const factors = new Map<string, Load>();
  let prop = propagate(model, factors, open);
  let rel = reliability(model, prop);
  const calls = graph.edges.filter((e) => e.kind !== "replication" && (e.retries || e.breaker));

  for (let round = 0; calls.length > 0 && round < MAX_ROUNDS; round++) {
    let change = 0;
    for (const edge of calls) {
      const next: Load = { read: 1, write: 1 };
      for (const cls of CLASSES) {
        const p = rel.attemptFail(edge, cls);
        const key = `${edge.id}|${cls}`;
        if (edge.breaker && p >= BREAKER_THRESHOLD) open.add(key);
        next[cls] = attempts(p, edge.retries ?? 0) * (open.has(key) ? BREAKER_PROBE : 1);
      }
      const last = factors.get(edge.id) ?? { read: 1, write: 1 };
      change = Math.max(change, Math.abs(next.read - last.read), Math.abs(next.write - last.write));
      factors.set(edge.id, next);
    }
    if (change < 1e-6) break;
    prop = propagate(model, factors, open);
    rel = reliability(model, prop);
  }

  /** Requests (not attempts) answered without the dependency, per second. */
  let fallbackRps = 0;
  let openBreakers = 0;
  for (const edge of calls) {
    let isOpen = false;
    for (const cls of CLASSES) {
      const sent = prop.edgeLoad.get(edge.id)![cls];
      const asked = edge.cut ? 0 : sent / (factors.get(edge.id)?.[cls] ?? 1);
      if (!open.has(`${edge.id}|${cls}`) || (!edge.cut && asked <= 0)) continue;
      isOpen = true;
      // shortcut: a cut connection carries nothing, so its fallback traffic isn't counted.
      if (edge.breaker === "fallback") fallbackRps += asked * (1 - BREAKER_PROBE);
    }
    if (isOpen) openBreakers += 1;
  }

  return { model, prop, rel, openBreakers, fallbackRps };
}
