import { describe, expect, it } from "vitest";
import { applyBatch, buildTemplate, emptyGraph, type Graph, type Op } from "../graph";
import { compareDesigns, p99Noise } from "./compare";

const edit = (graph: Graph, ...ops: Op[]): Graph => {
  const result = applyBatch(graph, ops);
  if (!result.ok) throw new Error(result.errors[0]!.message);
  return result.graph;
};
const base = buildTemplate("three-tier");
const verdicts = (a: Graph, b: Graph) => Object.fromEntries(compareDesigns(a, b).measures.map((m) => [m.id, m.verdict]));

describe("compareDesigns", () => {
  it("finds no difference between a design and itself", () => {
    const c = compareDesigns(base, base);
    expect(c.unchanged).toBe(true);
    expect(c.measures.every((m) => m.verdict === "same")).toBe(true);
  });

  it("does not count a traffic change as a design change", () => {
    const c = compareDesigns(base, edit(base, { type: "setWorkload", rps: 1_000, readRatio: 0.5 }));
    expect(c.unchanged).toBe(true);
    for (const m of c.measures) expect(m.now).toBe(m.before);
  });

  it("weighs a fix against its price, and names what changed", () => {
    const fixed = edit(base, { type: "updateNode", id: "pg", props: { shards: 2 } });
    expect(verdicts(base, fixed)).toMatchObject({ success: "better", cost: "worse" });
    expect(verdicts(fixed, base)).toMatchObject({ success: "worse", cost: "better" });
    expect(compareDesigns(base, fixed)).toMatchObject({ unchanged: false, added: [], removed: [], changed: ["Postgres (primary)"] });
  });

  it("lists added and removed components", () => {
    const c = compareDesigns(base, edit(base, { type: "removeNode", id: "redis" }, { type: "addNode", id: "q", kind: "queue", label: "Kafka" }));
    expect(c.added).toEqual(["Kafka"]);
    expect(c.removed).toEqual(["Redis"]);
    // The API lost its connection to Redis.
    expect(c.changed).toEqual(["API"]);
  });

  it("notices a failed zone, which no component records", () => {
    expect(compareDesigns(base, edit(base, { type: "failZone", zone: "a" })).unchanged).toBe(false);
  });

  it("has nothing to say about latency without traffic of that kind", () => {
    const reads = edit(base, { type: "setWorkload", readRatio: 1 });
    expect(compareDesigns(base, reads).measures.find((m) => m.id === "p99-write")).toMatchObject({ before: null, now: null, verdict: null });
    expect(() => compareDesigns(emptyGraph(), base)).not.toThrow();
  });

  it("does not report random latency differences", () => {
    // Client replicas change the seed and nothing else.
    const calm = edit(base, { type: "setWorkload", rps: 10_000 });
    const noisy = Array.from({ length: 20 }, (_, i) => compareDesigns(calm, edit(calm, { type: "replicate", id: "client", replicas: i + 2 })));
    const wrong = noisy.flatMap((c) => c.measures).filter((m) => m.verdict !== "same");
    // 100 verdicts; chance may still break through now and then.
    expect(wrong.length).toBeLessThanOrEqual(3);
  });

  it("allows more for fewer samples", () => {
    expect(p99Noise(10_000)).toBeCloseTo(0.12);
    expect(p99Noise(200)).toBeGreaterThan(0.8);
  });
});
