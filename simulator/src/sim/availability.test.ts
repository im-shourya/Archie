import { describe, expect, it } from "vitest";
import { applyBatch, emptyGraph, type Op } from "../graph";
import { availability } from "./availability";

const board = (ops: Op[]) => {
  const r = applyBatch(emptyGraph(), [
    { type: "addNode", id: "client", kind: "client", label: "Users" },
    ...ops,
    { type: "setWorkload", rps: 10, readRatio: 0.9, peakMultiplier: 1 },
  ]);
  if (!r.ok) throw new Error(r.errors[0]!.message);
  return r.graph;
};
const lbAndApi = (props: object = {}) =>
  board([
    { type: "addNode", id: "lb", kind: "lb", label: "LB" },
    { type: "addNode", id: "api", kind: "service", label: "API", props },
    { type: "connect", from: "client", to: "lb" },
    { type: "connect", from: "lb", to: "api" },
  ]);

describe("availability estimate", () => {
  // Both must be up: 0.9999 × 0.999 = 0.9989001. Downtime 0.0010999 × 43,800 = 48.2 minutes.
  it("multiplies a chain", () => {
    const a = availability(lbAndApi())!;
    expect(a.availability).toBeCloseTo(0.9989001, 6);
    expect(a.downtimeMinutes).toBeCloseTo(48.2, 1);
  });

  // Both service copies down together: 0.001² = 1e-6, leaving 0.9999 × 0.999999.
  it("counts a second instance", () => {
    expect(availability(lbAndApi({ replicas: 2 }))!.availability).toBeCloseTo(0.999899, 6);
  });

  it("scores two instances in one zone below two across zones", () => {
    const one = availability(lbAndApi({ replicas: 2, zones: ["a"] }))!.availability;
    const two = availability(lbAndApi({ replicas: 2, zones: ["a", "b"] }))!.availability;
    expect(one).toBeLessThan(two);
  });

  it("ignores injected faults and has nothing to say about an empty board", () => {
    const faulted = applyBatch(lbAndApi(), [{ type: "fail", id: "api" }]);
    expect(faulted.ok && availability(faulted.graph)!.availability).toBeCloseTo(0.9989001, 6);
    expect(availability(board([]))).toBeNull();
  });

  it("answers quickly at the pair limit", () => {
    const ids = Array.from({ length: 40 }, (_, i) => `s${i}`);
    const graph = board(ids.slice(0, 12).map((id) => ({ type: "addNode", id, kind: "service", label: id })));
    const more = applyBatch(graph, ids.slice(12, 36).map((id) => ({ type: "addNode", id, kind: "service", label: id })));
    const all = more.ok && applyBatch(more.graph, ids.slice(36).map((id) => ({ type: "addNode", id, kind: "service", label: id })));
    const started = Date.now();
    expect(all && all.ok && availability(all.graph)).toBeTruthy();
    expect(Date.now() - started).toBeLessThan(2_000);
  });
});
