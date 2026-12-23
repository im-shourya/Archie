import { describe, expect, it } from "vitest";
import { unsupportedNumbers } from "./numbers";

describe("unsupportedNumbers", () => {
  const ok = (message: string, source: string) => expect(unsupportedNumbers(message, source)).toEqual([]);

  it("compares whole values, not substrings", () => {
    expect(unsupportedNumbers("p99 is 6 ms", "p99 612 ms")).toEqual(["6 ms"]);
  });

  it("rounds the source to the decimals shown", () => {
    ok("ρ is 0.83", "ρ=0.8312");
    ok("read p99 is 1.2 s", "read p99 1,207 ms");
  });

  it("matches units: percent and fraction, k and thousands", () => {
    ok("a 90% hit rate", "hit=0.9");
    ok("50k rps", "workload: 50,000 rps");
    ok("1.5M rps", "1,500,000 rps");
  });

  it("ignores percentile names and digits inside ids", () => {
    ok("p99 on pg-r1 and api-2 is high", "nothing");
  });

  it("counts x30 as a number", () => {
    ok("30 replicas", "[service x30]");
  });

  it("can ignore plain counts and check only measured values", () => {
    expect(unsupportedNumbers("add 3 replicas to reach 40 ms at $99 and ρ=0.4", "", true)).toEqual(["40 ms", "99", "0.4"]);
  });
});
