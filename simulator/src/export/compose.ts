import { effectiveProps, type ArchNode, type Graph, type NodeKind } from "../graph";
import { buildModel } from "../sim/model";
import { fanOutPlan, routingTargets } from "../sim/plan";
import type { RequestClass } from "../sim/types";

/**
 * A runnable Docker Compose lab for a board, as one file. Text only: nothing here runs anything.
 * Labels and the board name reach the file only as quoted comments; everything else comes from
 * validated ids and numbers.
 */

export const MAX_LAB_COMPONENTS = 25;
const MAX_LAB_REPLICAS = 3;
const MAX_LAB_RPS = 50;
const FIRST_PROXY_PORT = 20_000;

/** A board the lab can't be built from; the message is meant for the user. */
export class LabError extends Error {
  override name = "LabError";
}

export interface ComposeInput {
  name: string;
  graph: Graph;
  /** Fresh random letters and digits for this file's throwaway databases. */
  passwords: { sql: string; cache: string; queue: string };
}

/** Real servers, spoken to with just enough of their protocol to get one reply back. */
const STORES: Partial<Record<NodeKind, { image: string; port: number; hello: string }>> = {
  sql: { image: "postgres:17-alpine", port: 5432, hello: "0000000804d2162f" }, // SSLRequest
  cache: { image: "redis:8-alpine", port: 6379, hello: "50494e470d0a" }, // PING
  queue: { image: "rabbitmq:4-alpine", port: 5672, hello: "414d515000000901" }, // AMQP 0-9-1
};

const STAND_IN = `const http = require("node:http");
const net = require("node:net");
const cfg = JSON.parse(process.env.LAB);

function open({ at, hello }) {
  const [host, port] = at.split(":");
  return new Promise((resolve, reject) => {
    const socket = net.connect(Number(port), host, () => socket.write(Buffer.from(hello, "hex")));
    const fail = (err) => { socket.destroy(); reject(err); };
    socket.setTimeout(5000, () => fail(new Error("timeout")));
    socket.on("error", fail);
    socket.on("close", () => reject(new Error("closed")));
    socket.once("data", () => { socket.destroy(); resolve(); });
  });
}

function get({ at }, path) {
  return new Promise((resolve, reject) => {
    const req = http.get("http://" + at + path, { timeout: 5000 }, (res) => {
      res.resume();
      res.statusCode < 400 ? resolve() : reject(new Error("upstream " + res.statusCode));
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

const call = (c, path) => (c.hello ? open(c) : get(c, path));
const all = async (calls, path) => { for (const c of calls) await call(c, path); };

function pick(calls) {
  let at = Math.random();
  for (const c of calls) if ((at -= c.share) < 0) return c;
  return calls[calls.length - 1];
}

http.createServer(async (req, res) => {
  const plan = req.url === "/w" ? cfg.write : cfg.read;
  try {
    await new Promise((r) => setTimeout(r, cfg.ms));
    if (plan.route) {
      if (plan.route.length && Math.random() >= plan.hit) await call(pick(plan.route), req.url);
    } else {
      await all(plan.caches, req.url);
      if (!(plan.hit && Math.random() < plan.hit)) await all(plan.stores, req.url);
      await all(plan.others, req.url);
    }
    res.end("ok");
  } catch (err) {
    res.statusCode = 502;
    res.end(String(err.message));
  }
}).listen(8080);
`;

/** A quoted comment that no label can break out of. */
const quoted = (text: string) =>
  JSON.stringify(text).replace(/[\u007f-\u009f\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

/** `content: |` block; Compose reads `$` as a variable, so it is doubled. */
const block = (text: string) =>
  text
    .replace(/\$/g, () => "$$")
    .trimEnd()
    .split("\n")
    .map((line) => (line ? `      ${line}` : ""))
    .join("\n");

const LIMITS = ['    cpus: "0.5"', "    mem_limit: 256m"];

export function toCompose({ name, graph, passwords }: ComposeInput): string {
  const parts = graph.nodes.filter((n) => n.kind !== "client");
  if (parts.length > MAX_LAB_COMPONENTS) {
    throw new LabError(`The lab holds at most ${MAX_LAB_COMPONENTS} components; this board has ${parts.length}.`);
  }
  if (Object.values(passwords).some((p) => !/^[A-Za-z0-9]{8,}$/.test(p))) throw new LabError("Bad lab password.");
  if (graph.nodes.some((n) => !/^[a-z][a-z0-9-]*$/.test(n.id))) throw new LabError("A component has an invalid id.");

  // The design as drawn: faults are something you inject in the running lab.
  const { downZones: _down, ...drawn } = graph;
  const model = buildModel({
    ...drawn,
    nodes: graph.nodes.map((n) => ({ ...n, status: "up" as const })),
    edges: graph.edges.map(({ cut: _cut, ...e }) => e),
  });
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const isStandIn = (n: ArchNode) => n.kind !== "client" && !STORES[n.kind];

  // One Toxiproxy proxy per connection that something in the lab actually uses.
  const proxies = graph.edges
    .filter((e) => e.kind !== "replication" && !STORES[byId.get(e.from)!.kind] && byId.get(e.to)!.kind !== "client")
    .map((e, i) => {
      const to = byId.get(e.to)!;
      return {
        edge: e,
        name: `${e.from}_${e.to}`,
        port: FIRST_PROXY_PORT + i,
        upstream: `app-${to.id}:${STORES[to.kind]?.port ?? 8080}`,
      };
    });
  const entries = proxies.filter((p) => byId.get(p.edge.from)!.kind === "client" && isStandIn(byId.get(p.edge.to)!));
  if (entries.length === 0) throw new LabError("Connect your users to a service, gateway or load balancer first.");

  const target = (edgeId: string) => {
    const proxy = proxies.find((p) => p.edge.id === edgeId);
    if (!proxy) return null;
    const hello = STORES[byId.get(proxy.edge.to)!.kind]?.hello;
    return { at: `toxiproxy:${proxy.port}`, ...(hello ? { hello } : {}) };
  };
  const targets = (edges: { id: string }[]) => edges.flatMap((e) => target(e.id) ?? []);
  const planFor = (node: ArchNode, cls: RequestClass) => {
    if (node.kind === "lb" || node.kind === "gateway" || node.kind === "cdn") {
      return {
        hit: node.kind === "cdn" && cls === "read" ? effectiveProps(node).hitRate : 0,
        route: routingTargets(model, node.id, cls).targets.flatMap((t) => {
          const to = target(t.edge.id);
          return to ? [{ ...to, share: t.share }] : [];
        }),
      };
    }
    const plan = fanOutPlan(model, node.id, cls);
    return { caches: targets(plan.caches), stores: targets(plan.stores), others: targets(plan.others), hit: plan.hitRate };
  };

  const peak = graph.workload.rps * graph.workload.peakMultiplier;
  const factor = peak > MAX_LAB_RPS ? MAX_LAB_RPS / peak : 1;
  const rps = Math.max(1, Math.round(peak * factor));

  const services = parts.flatMap((node) => {
    const store = STORES[node.kind];
    const head = [`  # ${quoted(node.label)}`, `  app-${node.id}:`, `    image: ${store?.image ?? "node:22-alpine"}`];
    if (node.kind === "sql") return [...head, "    environment:", `      POSTGRES_PASSWORD: ${passwords.sql}`, ...LIMITS];
    if (node.kind === "cache") return [...head, `    command: ["redis-server", "--requirepass", "${passwords.cache}"]`, ...LIMITS];
    if (node.kind === "queue") {
      return [...head, "    environment:", "      RABBITMQ_DEFAULT_USER: lab", `      RABBITMQ_DEFAULT_PASS: ${passwords.queue}`, ...LIMITS];
    }
    const { latencyMs, replicas } = effectiveProps(node);
    const lab = { ms: latencyMs, read: planFor(node, "read"), write: planFor(node, "write") };
    return [
      ...head,
      '    command: ["node", "/app/standin.js"]',
      "    configs:",
      "      - source: standin",
      "        target: /app/standin.js",
      "    environment:",
      `      LAB: ${JSON.stringify(JSON.stringify(lab))}`,
      "    deploy:",
      `      replicas: ${Math.min(replicas, MAX_LAB_REPLICAS)}`,
      ...LIMITS,
    ];
  });

  const toxiproxy = proxies.map((p) => ({ name: p.name, listen: `0.0.0.0:${p.port}`, upstream: p.upstream, enabled: !p.edge.cut }));
  const load = `import http from "k6/http";
import { check } from "k6";

const targets = ${JSON.stringify(entries.map((p) => `http://toxiproxy:${p.port}/`))};
const readRatio = ${graph.workload.readRatio};

export const options = {
  scenarios: {
    load: {
      executor: "ramping-arrival-rate",
      startRate: 1,
      timeUnit: "1s",
      preAllocatedVUs: 50,
      maxVUs: 200,
      stages: [{ target: ${rps}, duration: "30s" }, { target: ${rps}, duration: "2m" }],
    },
  },
};

export default function () {
  const url = targets[Math.floor(Math.random() * targets.length)];
  check(http.get(url + (Math.random() < readRatio ? "r" : "w")), { ok: (r) => r.status === 200 });
}
`;

  const example = entries[0]!.name;
  return [
    `# Archie lab for ${quoted(name)}`,
    "#",
    "# Needs Docker Compose 2.23.1 or newer. From the folder holding this file:",
    "#   docker compose -f archie-lab.yaml up -d",
    "#   docker compose -f archie-lab.yaml --profile load run --rm k6",
    "#   docker compose -f archie-lab.yaml down -v",
    "#",
    `# Load: ${rps} requests/s, ${factor < 1 ? `your peak of ${Math.round(peak)} scaled by ${factor.toPrecision(3)}` : "your peak"}.`,
    "# The lab shows how the design behaves, not how much it can carry.",
    "#",
    "# Slow one connection down, or cut it (proxy names are from_to):",
    `#   curl -X POST http://127.0.0.1:8474/proxies/${example}/toxics -d '{"type":"latency","attributes":{"latency":500}}'`,
    `#   curl -X POST http://127.0.0.1:8474/proxies/${example} -d '{"enabled":false}'`,
    "#",
    "# What is real and what is not: databases, caches and queues are real servers that only get a",
    "# handshake, no queries. The hit rate decides whether the store behind a cache is called.",
    "# Everything else is a small stand-in that waits its latency and calls its dependencies. Queue",
    `# consumers are not driven, nothing replicates, and at most ${MAX_LAB_REPLICAS} instances run of anything.`,
    "# Timeouts, retries, circuit breakers and load shedding are not emulated.",
    "",
    "services:",
    ...services,
    "  toxiproxy:",
    "    image: ghcr.io/shopify/toxiproxy:2.12.0",
    '    command: ["-host=0.0.0.0", "-config=/config/toxiproxy.json"]',
    "    configs:",
    "      - source: toxiproxy",
    "        target: /config/toxiproxy.json",
    "    ports:",
    '      - "127.0.0.1:8474:8474"',
    `      - "127.0.0.1:8080:${entries[0]!.port}"`,
    ...LIMITS,
    "  k6:",
    "    image: grafana/k6:1.3.0",
    '    profiles: ["load"]',
    '    command: ["run", "/scripts/load.js"]',
    "    configs:",
    "      - source: load",
    "        target: /scripts/load.js",
    ...LIMITS,
    "",
    "configs:",
    "  standin:",
    "    content: |",
    block(STAND_IN),
    "  toxiproxy:",
    "    content: |",
    block(JSON.stringify(toxiproxy, null, 2)),
    "  load:",
    "    content: |",
    block(load),
    "",
  ].join("\n");
}
