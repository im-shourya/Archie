import { describe, expect, it } from "vitest";
import { calloutBelow } from "../../frontend/src/features/board/layout";

describe("calloutBelow", () => {
  const card = { x: 0, y: 500 };

  it("stays above when nothing is near, or the card is unknown", () => {
    expect(calloutBelow("a", { a: card })).toBe(false);
    expect(calloutBelow("missing", { a: card })).toBe(false);
  });

  it("moves below only when more cards sit above", () => {
    expect(calloutBelow("a", { a: card, b: { x: 0, y: 340 } })).toBe(true);
    expect(calloutBelow("a", { a: card, b: { x: 0, y: 660 } })).toBe(false);
    expect(calloutBelow("a", { a: card, b: { x: 0, y: 340 }, c: { x: 0, y: 660 } })).toBe(false);
  });
});
