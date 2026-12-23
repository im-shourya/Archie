import type { NodeKind, NodeProps } from "./types";

/**
 * Named products, each a catalog kind with its numbers filled in. Data only: the simulator treats
 * them as their kind. Figures are teaching estimates, not benchmarks.
 */
export interface Preset {
  id: string;
  label: string;
  kind: NodeKind;
  props: Partial<NodeProps>;
  /** Phrases that pick this preset in "add a …", exactly. Bare "redis" stays the plain cache. */
  aliases: readonly string[];
  /** What the numbers stand for, shown under the name. */
  basis: string;
}

const ESTIMATE = "Teaching estimate, Dec 2026";

const preset = (
  id: string,
  label: string,
  kind: NodeKind,
  props: Partial<NodeProps>,
  aliases: string[],
  basis = ESTIMATE,
): Preset => ({ id, label, kind, props, aliases, basis });

const perf = (capacityRps: number, latencyMs: number, costPerReplica?: number): Partial<NodeProps> => ({
  capacityRps,
  latencyMs,
  ...(costPerReplica === undefined ? {} : { costPerReplica }),
});

const MEMORY = perf(100_000, 1, 160);
const BROKER = perf(20_000, 5, 150);

export const PRESETS: readonly Preset[] = [
  preset("redis-cache", "Redis as cache", "cache", MEMORY, ["redis cache"]),
  preset("valkey", "Valkey", "cache", MEMORY, ["valkey"]),
  preset("memcached", "Memcached", "cache", MEMORY, ["memcached"]),
  preset("redis-store", "Redis as store", "nosql", MEMORY, ["redis store"], "Sessions, counters. Cache-backed if beside a cache"),
  preset("redis-stream", "Redis as stream", "queue", {}, ["redis stream"]),
  preset("redis-lock", "Redis as lock", "nosql", { ...MEMORY, shards: 1 }, ["redis lock"], "One shard. Cache-backed if beside a cache"),
  preset("kafka", "Kafka", "queue", perf(15_000, 5, 150), ["kafka"]),
  preset("rabbitmq", "RabbitMQ", "queue", BROKER, ["rabbitmq"]),
  preset("sqs", "SQS", "queue", perf(1_000_000, 10), ["sqs"], "No practical limit; flat cost, not per request"),
  preset("cassandra", "Cassandra", "nosql", perf(20_000, 5, 300), ["cassandra"]),
  preset("dynamodb", "DynamoDB", "nosql", perf(2_500, 5), ["dynamodb", "dynamo"], "Per partition; flat cost, not per request"),
  preset("mongodb", "MongoDB", "nosql", {}, ["mongodb", "mongo"]),
  preset("elasticsearch", "Elasticsearch", "search", {}, ["elasticsearch"]),
  preset("vector-db", "Vector database", "search", perf(1_000, 10, 250), ["vector database", "vector db"]),
  preset("flink", "Flink", "worker", perf(1_000, 50, 80), ["flink"]),
  preset("etcd", "etcd", "nosql", { ...perf(10_000, 5), shards: 1 }, ["etcd"]),
  preset("waf", "WAF", "gateway", perf(100_000, 1), ["waf"]),
  preset("auth", "Auth service", "service", {}, ["auth service"], "Call it from the API, not beside it on a gateway"),
];
