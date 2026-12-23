import { describe, expect, it } from "vitest";
import { graphToBatches } from "../export/rebuild";
import { simulate } from "../sim/simulate";
import { changedNodeIds } from "./diff";
import { applyBatch, type Op } from "./ops";
import { buildTemplate } from "./templates";
import { emptyGraph, type Graph } from "./types";

const base = buildTemplate("three-tier");
const edit = (graph: Graph, ops: Op[]) => {
  const r = applyBatch(graph, ops);
  if (!r.ok) throw new Error(r.errors.map((e) => e.message).join("\n"));
  return r.graph;
};
const set: Op[] = [
  { type: "updateNode", id: "api", props: { slowFactor: 2, zones: ["a", "b"] } },
  { type: "updateEdge", from: "api", to: "pg", cut: true, timeoutMs: 200, retries: 2, breaker: "fail" },
  { type: "failZone", zone: "a" },
];

describe("fault, zone and resilience fields", () => {
  it("are stored, survive other edits, and rebuild from ops", () => {
    const faulted = edit(base, set);
    const later = edit(faulted, [{ type: "setWorkload", rps: 1 }]);
    expect(later.downZones).toEqual(["a"]);
    const rebuilt = graphToBatches(later).reduce(edit, emptyGraph());
    expect(rebuilt.downZones).toEqual(["a"]);
    expect(rebuilt.edges).toEqual(later.edges);
    expect(rebuilt.nodes).toEqual(later.nodes);
  });

  it("clears with null or false, leaving no key behind", () => {
    const cleared = edit(edit(base, set), [
      { type: "updateEdge", from: "api", to: "pg", cut: false, timeoutMs: null, retries: null, breaker: null },
      { type: "recoverZone", zone: "a" },
      { type: "updateNode", id: "api", props: { slowFactor: null, zones: null } },
    ]);
    expect({ ...cleared, version: 0 }).toEqual({ ...base, version: 0 });
    expect(simulate({ ...cleared, version: base.version })).toEqual(simulate(base));
  });

  it("keeps call settings off other connections", () => {
    const r = applyBatch(base, [
      { type: "addNode", id: "q", kind: "queue", label: "Q" },
      { type: "connect", from: "api", to: "q", kind: "async" },
      { type: "updateEdge", from: "api", to: "q", retries: 1 },
    ]);
    expect(r.ok ? null : r.errors[0]?.code).toBe("BAD_EDGE");
  });

  it("puts edge settings on the first leg of insertBetween, and counts them as a change", () => {
    const faulted = edit(base, set);
    expect(changedNodeIds(base, faulted)).toEqual(expect.arrayContaining(["api", "pg"]));
    const split = edit(faulted, [{ type: "insertBetween", from: "api", to: "pg", node: { kind: "service", label: "Proxy" } }]);
    expect(split.edges.find((e) => e.id === "api->proxy")).toMatchObject({ cut: true, retries: 2 });
    expect(split.edges.find((e) => e.id === "proxy->pg")).not.toHaveProperty("cut");
  });

  it("refuses them on a client", () => {
    const r = applyBatch(base, [{ type: "updateNode", id: "client", props: { slowFactor: 2 } }]);
    expect(r.ok).toBe(false);
  });
});
