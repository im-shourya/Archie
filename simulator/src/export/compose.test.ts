import { describe, expect, it } from "vitest";
import { applyBatch, emptyGraph, type Graph, type Op } from "../graph";
import { toCompose } from "./compose";

const passwords = { sql: "sqlpass123", cache: "cachepass123", queue: "queuepass123" };

function build(ops: Op[]): Graph {
  const r = applyBatch(emptyGraph(), ops);
  if (!r.ok) throw new Error(r.errors[0]!.message);
  return r.graph;
}

const board = build([
  { type: "addNode", id: "client", kind: "client", label: "Users" },
  { type: "addNode", id: "api", kind: "service", label: 'evil\n  x: ${HOME}: "y"\u2028z', props: { replicas: 9 } },
  { type: "addNode", id: "db", kind: "sql", label: "DB" },
  { type: "addNode", id: "hot", kind: "cache", label: "Cache" },
  { type: "connect", from: "client", to: "api" },
  { type: "connect", from: "api", to: "hot" },
  { type: "connect", from: "api", to: "db" },
  { type: "updateEdge", from: "api", to: "db", cut: true },
  { type: "setWorkload", rps: 1000, readRatio: 0.9, peakMultiplier: 2 },
]);

describe("compose lab", () => {
  const yaml = toCompose({ name: "My board", graph: board, passwords });

  it("keeps labels inside comments", () => {
    const lines = yaml.split(/\r?\n|\u2028/);
    expect(lines.filter((l) => l.includes("evil"))).toEqual([expect.stringMatching(/^ {2}# "evil\\n/)]);
  });

  it("caps replicas, scales the load, binds to this machine and starts cut links disabled", () => {
    expect(yaml).toContain("replicas: 3");
    expect(yaml).toContain("Load: 50 requests/s, your peak of 2000 scaled by 0.0250");
    expect(yaml).toContain('"127.0.0.1:8474:8474"');
    expect(yaml).toMatch(/"name": "api_db",[^}]*"enabled": false/);
  });

  it("leaves no single $ for Compose to interpolate", () => {
    const body = yaml.split("\n").filter((l) => !l.trimStart().startsWith("#"));
    expect(body.join("\n").replace(/\$\$/g, "")).not.toContain("$");
  });

  it("says why when there is nothing to send traffic to", () => {
    const empty = build([{ type: "addNode", id: "client", kind: "client", label: "Users" }]);
    expect(() => toCompose({ name: "x", graph: empty, passwords })).toThrow("Connect your users");
  });
});
