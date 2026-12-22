import { describe, expect, it } from "vitest";
import { sketch, SKETCH_H, SKETCH_W } from "../../frontend/src/features/home/sketch";

const graph = (ids: string[], pairs: [string, string][] = []) => ({
  nodes: ids.map((id) => ({ id })),
  edges: pairs.map(([from, to]) => ({ from, to })),
});

describe("sketch", () => {
  it("draws nothing for an empty board", () => {
    expect(sketch(graph([])).at.size).toBe(0);
  });

  it("columns follow the longest path and a cycle does not hang", () => {
    const { at } = sketch(
      graph(["web", "api", "db"], [["web", "api"], ["api", "db"], ["web", "db"], ["db", "api"], ["api", "api"]]),
    );
    expect(at.get("web")!.x).toBeLessThan(at.get("api")!.x);
    expect(at.get("api")!.x).toBeLessThan(at.get("db")!.x);
    expect(sketch(graph(["a", "b"], [["a", "b"], ["b", "a"]])).at.size).toBe(2);
  });

  it("keeps 60 unconnected nodes apart and on the sheet", () => {
    const { at, w, h } = sketch(graph(Array.from({ length: 60 }, (_, i) => `n${i}`)));
    const points = [...at.values()];
    expect(new Set(points.map((p) => `${p.x},${p.y}`)).size).toBe(60);
    for (const p of points) {
      expect(p.x - w / 2).toBeGreaterThanOrEqual(0);
      expect(p.x + w / 2).toBeLessThanOrEqual(SKETCH_W);
      expect(p.y - h / 2).toBeGreaterThanOrEqual(0);
      expect(p.y + h / 2).toBeLessThanOrEqual(SKETCH_H);
    }
  });
});
