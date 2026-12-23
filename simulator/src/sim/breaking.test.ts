import { describe, expect, it } from "vitest";
import { applyBatch, emptyGraph, type Op } from "../graph";
import { breakingPoint } from "./breaking";

const build = (ops: Op[]) => {
  const r = applyBatch(emptyGraph(), ops);
  if (!r.ok) throw new Error("bad ops");
  return r.graph;
};
const board = (capacityRps: number) =>
  build([
    { type: "addNode", id: "client", kind: "client", label: "Users" },
    { type: "addNode", id: "api", kind: "service", label: "API", props: { capacityRps } },
    { type: "connect", from: "client", to: "api" },
    { type: "setWorkload", rps: 100, peakMultiplier: 1 },
  ]);

describe("breaking point", () => {
  // Past capacity, success = capacity / rps, so 99% holds up to 1,000 / 0.99 = 1,010.1 rps.
  it("finds the last rps that keeps 99%", () => {
    expect(breakingPoint(board(1_000))).toEqual({ rps: 1_010, firstToFail: "api" });
  });

  it("is null when nothing gives way, and 0 when nothing works", () => {
    expect(breakingPoint(build([{ type: "addNode", id: "client", kind: "client", label: "Users" }]))).toBeNull();
    const down = applyBatch(board(1_000), [{ type: "fail", id: "api" }]);
    expect(down.ok && breakingPoint(down.graph)).toEqual({ rps: 0, firstToFail: null });
  });
});
