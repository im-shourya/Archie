import { describe, expect, it } from "vitest";
import { buildTemplate, TEMPLATES, type TemplateId } from "../graph";
import { simulate } from "./simulate";
import { traceRequest } from "./trace";

describe("follow one request", () => {
  it.each(Object.keys(TEMPLATES) as TemplateId[])("%s: the steps add up to the reported percentile", (id) => {
    const graph = buildTemplate(id);
    const before = simulate(graph);
    for (const cls of ["read", "write"] as const) {
      for (const [p, key] of [
        [0.5, "p50"],
        [0.99, "p99"],
      ] as const) {
        const reported = before.e2e[cls][key];
        const trace = traceRequest(graph, cls, p);
        if (reported === null) {
          expect(trace).toBeNull();
          continue;
        }
        const sum = trace!.spans.reduce((s, x) => s + x.ownMs, 0);
        expect(sum).toBeCloseTo(trace!.ms, 6);
        expect(Math.abs(trace!.ms - reported)).toBeLessThanOrEqual(0.05);
      }
    }
    // Tracing leaves the simulation itself untouched.
    expect(simulate(graph)).toEqual(before);
  });
});
