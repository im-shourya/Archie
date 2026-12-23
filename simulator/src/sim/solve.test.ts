import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyBatch, emptyGraph, type Graph, type Op } from "../graph";
import { simulate } from "./simulate";
import { successRate } from "./spof";

function build(ops: Op[], rps = 100): Graph {
  const r = applyBatch(emptyGraph(), [
    { type: "addNode", id: "client", kind: "client", label: "Users" },
    ...ops,
    { type: "setWorkload", rps, readRatio: 1, peakMultiplier: 1 },
  ]);
  if (!r.ok) throw new Error(r.errors[0]!.message);
  return r.graph;
}
const one = (props: object, edge: object = {}, rps = 100) =>
  build(
    [
      { type: "addNode", id: "api", kind: "service", label: "API", props },
      { type: "connect", from: "client", to: "api" },
      { type: "updateEdge", from: "client", to: "api", ...edge },
    ],
    rps,
  );

describe("load shedding", () => {
  // ρ = 2,000 / 1,000 = 2, shed at 0.8: 1 − 0.8/2 = 0.6 refused; 20 ms / 0.2 = 100 ms.
  it("refuses the excess and keeps the rest fast", () => {
    const api = simulate(one({ capacityRps: 1000, latencyMs: 20, shedAt: 0.8 }, {}, 2000)).nodes.api!;
    expect(api.errorRate).toBeCloseTo(0.6, 9);
    expect(api.meanMs).toBe(100);
  });
});

describe("retries", () => {
  // p = 0.5 with 2 retries: success 1 − 0.125 = 0.875; attempts 1 + 0.5 + 0.25 = 1.75.
  it("trades load for success", () => {
    const sim = simulate(one({ faultRate: 0.5 }, { retries: 2 }));
    expect(sim.e2e.successRate).toBeCloseTo(0.875, 9);
    expect(sim.edges["client->api"]!.rps).toBeCloseTo(175, 3);
  });

  // Three layers of 3 attempts over a dead dependency: 3 × 3 × 3 = 27 times the traffic.
  it("multiplies through layers", () => {
    const chain = ["client", "a", "b", "c"];
    const graph = build([
      ...chain.slice(1).map((id): Op => ({ type: "addNode", id, kind: "service", label: id, props: { capacityRps: 100_000 } })),
      ...chain.slice(1).flatMap((to, i): Op[] => [
        { type: "connect", from: chain[i]!, to },
        { type: "updateEdge", from: chain[i]!, to, retries: 2 },
      ]),
      { type: "fail", id: "c" },
    ]);
    expect(simulate(graph).nodes.c!.lambdaRead).toBeCloseTo(2700, 3);
  });

  // The service still serves its 100 rps, so success stays 100/120. With p⁴ = 1/6 each request
  // takes 0.8333 / (1 − p) = 2.308 attempts: 277 rps on the edge for no gain.
  it("add load but no success against an overloaded service", () => {
    const sim = simulate(one({ capacityRps: 100 }, { retries: 3 }, 120));
    expect(sim.e2e.successRate).toBeCloseTo(100 / 120, 5);
    expect(sim.edges["client->api"]!.rps).toBeCloseTo(277, 0);
  });
});

describe("circuit breaker", () => {
  it("lets only probes through a dead dependency, and can serve the rest without it", () => {
    const dead = { faultRate: 1 };
    const fail = simulate(one(dead, { breaker: "fail" }));
    expect(fail.e2e.successRate).toBeCloseTo(0, 9);
    expect(fail.edges["client->api"]!.rps).toBeCloseTo(5, 3);
    const fallback = simulate(one(dead, { breaker: "fallback" }));
    expect(fallback.e2e.successRate).toBeCloseTo(0.95, 9);
    expect(fallback.breakers).toEqual({ open: 1, fallbackRps: 95 });
  });
});

it("always ends with a success rate between 0 and 1", () => {
  fc.assert(
    fc.property(
      fc.record({
        rps: fc.integer({ min: 1, max: 100_000 }),
        retries: fc.integer({ min: 0, max: 5 }),
        timeoutMs: fc.integer({ min: 1, max: 60_000 }),
        breaker: fc.constantFrom("fail", "fallback", null),
        faultRate: fc.double({ min: 0, max: 1, noNaN: true }),
      }),
      ({ rps, faultRate, ...edge }) => {
        const rate = successRate(one({ faultRate }, edge, rps));
        expect(rate).toBeGreaterThanOrEqual(0);
        expect(rate).toBeLessThanOrEqual(1);
      },
    ),
    { numRuns: 50 },
  );
});
