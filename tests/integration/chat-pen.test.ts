import { describe, expect, it } from "vitest";
import { createPen, replyBlocks } from "../../frontend/src/features/chat/pen";

const marks = (pieces: { text: string; mark?: string }[]) =>
  pieces.flatMap((p) => (p.mark ? [`${p.mark}:${p.text}`] : []));

describe("chat pen marks", () => {
  it("marks each component once and circles at most two numbers per reply", () => {
    const pen = createPen(["API", "Postgres (primary)", "Redis"]);
    expect(marks(pen("The api is at ρ 1.40; Postgres serves p99 in 612 ms."))).toEqual([
      "name:api",
      "number:ρ 1.40",
      "name:Postgres",
      "number:612 ms",
    ]);
    expect(marks(pen("API and Redis: 96.3% ok."))).toEqual(["name:Redis"]);
  });

  it("leaves bare numbers, parts of words and absent components alone", () => {
    const text = "Add 5 replicas, 3 shards, to the rapid APIs in 2 steps.";
    expect(createPen(["API"])(text)).toEqual([{ text }]);
    expect(createPen([])(text)).toEqual([{ text }]);
  });

  it("circles percentages and rates, and keeps the text whole", () => {
    const text = "2,000 rps at 71%, then 12k req/s";
    const pieces = createPen(["C++ (x"])(text);
    expect(marks(pieces)).toEqual(["number:2,000 rps", "number:71%"]);
    expect(pieces.map((p) => p.text).join("")).toBe(text);
  });

  it("turns bullet lines into lists and keeps other line breaks", () => {
    expect(replyBlocks("## Plan\n1. one\n2. two\n\n- a\n- b\n")).toEqual([
      { type: "text", text: "Plan\n1. one\n2. two" },
      { type: "list", items: ["a", "b"] },
    ]);
  });
});
