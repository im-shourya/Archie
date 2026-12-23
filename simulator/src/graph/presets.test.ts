import { describe, expect, it } from "vitest";
import { emptyGraph } from "./types";
import { applyBatch } from "./ops";
import { PRESETS } from "./presets";

describe("component presets", () => {
  it.each(PRESETS.map((p) => [p.id, p] as const))("%s applies as its kind", (_, preset) => {
    const r = applyBatch(emptyGraph(), [{ type: "addNode", kind: preset.kind, label: preset.label, props: preset.props }]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.graph.nodes[0]!.props).toMatchObject(preset.props);
  });

  it("has unique ids and aliases", () => {
    for (const list of [PRESETS.map((p) => p.id), PRESETS.flatMap((p) => p.aliases)]) {
      expect(new Set(list).size).toBe(list.length);
    }
  });
});
