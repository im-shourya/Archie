import { describe, expect, it } from "vitest";
import { applyBatch, type Graph, type Op } from "../graph";
import { breakingPoint } from "../sim/breaking";
import { CHALLENGE_LIST, CHALLENGES } from "./bank";
import { buildChallenge, gradeChallenge } from "./grade";
import { CHALLENGE_FIXES } from "./references";
import type { Challenge, ChallengeId } from "./types";

function edit(graph: Graph, ...ops: Op[]): Graph {
  const result = applyBatch(graph, ops);
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("; "));
  return result.graph;
}
const failing = (graph: Graph, c: Challenge) => gradeChallenge(graph, c).filter((k) => k.pass === false).map((k) => k.id);
const fixed = (id: ChallengeId) => edit(buildChallenge(CHALLENGES[id]), ...CHALLENGE_FIXES[id]);
const kept = (graph: Graph, id: ChallengeId) => gradeChallenge(graph, CHALLENGES[id]).find((k) => k.id === "kept")!;

describe.each(CHALLENGE_LIST.map((c) => [c.id, c] as const))("challenge %s", (id, c) => {
  it("starts broken in exactly the stated way", () => {
    expect(failing(buildChallenge(c), c)).toEqual(c.targets);
  });

  it("has a fix that passes every check", () => {
    expect(failing(fixed(id), c)).toEqual([]);
  });

  it("is not solved by lowering the traffic", () => {
    expect(failing(edit(buildChallenge(c), { type: "setWorkload", rps: 1 }), c)).toEqual(c.targets);
  });

  it("is not solved with any original part removed", () => {
    for (const part of c.keep)
      expect(failing(edit(fixed(id), { type: "removeNode", id: part }), c), part).toContain("kept");
  });

  it("asks for a prediction only when something overloads before peak", () => {
    const first = breakingPoint({ ...buildChallenge(c) });
    if (c.predict) {
      expect(first!.rps).toBeLessThan(c.requirements.peakRps);
      expect(first!.rps).toBeGreaterThan(c.requirements.peakRps * 0.1);
      expect(first!.firstToFail).not.toBeNull();
    }
  });
});

describe("the original system check", () => {
  it("rejects numbers better than the part came with, on old and new parts", () => {
    const start = fixed("shop-checkout");
    expect(kept(edit(start, { type: "updateNode", id: "api", props: { capacityRps: 1_000_000 } }), "shop-checkout").actual).toBe(
      "Shop API: capacity changed by hand",
    );
    expect(kept(edit(start, { type: "updateNode", id: "api", props: { costPerReplica: 1 } }), "shop-checkout").pass).toBe(false);
    expect(kept(edit(fixed("news-site"), { type: "updateNode", id: "cache", props: { hitRate: 1 } }), "news-site").pass).toBe(false);
  });

  it("accepts a named product with its own numbers", () => {
    const redis = edit(fixed("news-site"), { type: "updateNode", id: "cache", props: { capacityRps: 100_000, latencyMs: 1, costPerReplica: 160 } });
    expect(kept(redis, "news-site").pass).toBe(true);
    const sqs: Op = { type: "updateNode", id: "queue", props: { capacityRps: 1_000_000, latencyMs: 10 } };
    expect(kept(edit(fixed("order-intake"), sqs), "order-intake").pass).toBe(true);
  });

  it("rejects bypassing the database, for one kind of request or through a dead end", () => {
    const start = buildChallenge(CHALLENGES["shop-checkout"]);
    const readsOnly = edit(start, { type: "disconnect", from: "api", to: "db" }, { type: "connect", from: "api", to: "db", traffic: "read" });
    expect(kept(readsOnly, "shop-checkout").actual).toBe("Orders DB gets too few writes");
    const decoy = edit(
      start,
      { type: "addNode", id: "decoy", kind: "service", label: "Decoy" },
      { type: "connect", from: "lb", to: "decoy" },
    );
    expect(kept(decoy, "shop-checkout").pass).toBe(false);
  });

  it("does not let you repair or multiply the payment provider", () => {
    const start = fixed("ticket-sale");
    expect(kept(edit(start, { type: "updateNode", id: "pay", props: { slowFactor: null } }), "ticket-sale").pass).toBe(false);
    expect(kept(edit(start, { type: "replicate", id: "pay", replicas: 50 }), "ticket-sale").pass).toBe(false);
  });
});
