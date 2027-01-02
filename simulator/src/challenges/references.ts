import type { Op } from "../graph";
import type { ChallengeId } from "./types";

/** One fix per challenge that passes every check, applied to its start. The answer key: tests only. */
const replicate = (id: string, replicas: number): Op => ({ type: "replicate", id, replicas });
const addCache: Op[] = [
  { type: "addNode", id: "cache", kind: "cache", label: "Cache", props: { replicas: 2 } },
  { type: "connect", from: "api", to: "cache", traffic: "read" },
];
const addCdn: Op = {
  type: "insertBetween",
  from: "client",
  to: "lb",
  node: { id: "cdn", kind: "cdn", label: "CDN", props: { replicas: 2 } },
};
const addStandby = (shards = 1): Op[] => [
  { type: "addNode", id: "db-r1", kind: "sql", label: "Read replica", props: { role: "replica", shards } },
  { type: "connect", from: "db", to: "db-r1", kind: "replication", traffic: "write" },
  { type: "updateNode", id: "db", props: { failover: true } },
];

export const CHALLENGE_FIXES: Record<ChallengeId, Op[]> = {
  "shop-checkout": [replicate("api", 7)],
  "news-site": addCache,
  "link-shortener": [replicate("lb", 2)],
  "startup-api": [
    replicate("api", 4),
    replicate("lb", 2),
    { type: "removeNode", id: "cache" },
    { type: "updateNode", id: "db", props: { shards: 1 } },
    { type: "updateNode", id: "db-r1", props: { shards: 1 } },
  ],
  "booking-site": addStandby(),
  "image-host": [addCdn],
  "chat-history": [{ type: "updateNode", id: "messages", props: { shards: 4, replicas: 2 } }],
  "order-intake": [
    {
      type: "insertBetween",
      from: "api",
      to: "invoices",
      node: { id: "queue", kind: "queue", label: "Queue", props: { replicas: 2 } },
    },
  ],
  "ticket-sale": [{ type: "updateEdge", from: "api", to: "pay", timeoutMs: 200, breaker: "fallback" }],
  "social-feed": [addCdn, ...addCache, ...addStandby(2), replicate("lb", 2)],
};
