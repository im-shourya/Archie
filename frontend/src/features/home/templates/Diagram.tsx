import { buildTemplate, type TemplateId } from "@archie/simulator";
import { KindIcon } from "@/components/icons/KindIcon";
import styles from "./templates.module.css";

const W = 300;
const H = 420;
const NODE_W = 126;
const NODE_H = 42;

/** Repeatable "hand" wobble in [-1, 1], so the server always draws the same line. */
const wobble = (seed: number) => {
  const v = Math.sin(seed * 127.1) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};

const n = (v: number) => Math.round(v * 10) / 10;

/** A box drawn in four pen strokes: corners a little off, sides a little bowed. */
function inkedBox(seed: number) {
  const x = NODE_W / 2;
  const y = NODE_H / 2;
  const corners = [[-x, -y], [x, -y], [x, y], [-x, y]].map(([cx, cy], i) => [
    cx! + wobble(seed + i) * 1.5,
    cy! + wobble(seed + i + 9) * 1.3,
  ]) as [number, number][];
  return (
    corners.reduce((d, [cx, cy], i) => {
      if (i === 0) return `M${n(cx)} ${n(cy)}`;
      const [px, py] = corners[i - 1]!;
      return `${d}Q${n((px + cx) / 2 + wobble(seed + i + 20))} ${n((py + cy) / 2 + wobble(seed + i + 30) * 1.4)} ${n(cx)} ${n(cy)}`;
    }, "") + "Z"
  );
}

/** Long names break after the first word: "Postgres" / "replica 1". */
function labelLines(label: string) {
  const space = label.indexOf(" ");
  return label.length > 13 && space > 0 ? [label.slice(0, space), label.slice(space + 1)] : [label];
}

/**
 * One row per step from the entry node. A lone node sits under its only caller, or in the
 * middle, where a line that skips rows passes between the pairs.
 * shortcut: two nodes per row at most fit the card, use the board's layout for wider templates.
 */
function place(graph: ReturnType<typeof buildTemplate>) {
  const row = new Map(graph.nodes.map((node) => [node.id, 0]));
  for (const _ of graph.nodes)
    for (const e of graph.edges) row.set(e.to, Math.max(row.get(e.to)!, row.get(e.from)! + 1));

  const rows = Math.max(...row.values()) + 1;
  const at = new Map<string, { x: number; y: number }>();
  for (let r = 0; r < rows; r++) {
    const peers = graph.nodes.filter((node) => row.get(node.id) === r);
    peers.forEach((node, i) => {
      const callers = graph.edges.flatMap((e) => (e.to === node.id ? [at.get(e.from)!.x] : []));
      const x =
        peers.length > 1
          ? W / 2 + (i - (peers.length - 1) / 2) * (NODE_W + 14)
          : callers.length === 1
            ? callers[0]!
            : W / 2;
      at.set(node.id, { x, y: 42 + (r * (H - 84)) / (rows - 1) });
    });
  }
  return at;
}

/** The template's real graph, inked on the card. The card's text carries the meaning. */
export function Diagram({ id }: { id: TemplateId }) {
  const graph = buildTemplate(id);
  const at = place(graph);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={styles.drawing} aria-hidden>
      <g className={styles.edges}>
        {graph.edges.map((e, i) => {
          const a = at.get(e.from)!;
          const b = at.get(e.to)!;
          // Leave and arrive a little towards the other end, so a fork reads as two lines.
          const lean = Math.max(-34, Math.min(34, (b.x - a.x) * 0.4));
          const [x1, y1] = [a.x + lean, a.y + NODE_H / 2 + 2];
          const [x2, y2] = [b.x - lean * 0.6, b.y - NODE_H / 2 - 4];
          const bow = (y2 - y1) * 0.45;
          const w = wobble(i + 3) * 1.5;
          return (
            <g key={e.id}>
              <path
                d={`M${n(x1)} ${n(y1)}C${n(x1 + w)} ${n(y1 + bow)} ${n(x2 - w)} ${n(y2 - bow)} ${n(x2)} ${n(y2)}`}
                strokeDasharray={e.kind === "call" ? undefined : "4 4"}
              />
              <path d={`M${n(x2 - 4.5)} ${n(y2 - 5.5 + w / 2)}L${n(x2)} ${n(y2)}L${n(x2 + 4.2)} ${n(y2 - 5.8)}`} />
            </g>
          );
        })}
      </g>
      {graph.nodes.map((node, i) => {
        const { x, y } = at.get(node.id)!;
        const box = inkedBox(i * 7 + id.length);
        const lines = labelLines(node.label);
        return (
          <g key={node.id} transform={`translate(${n(x)} ${n(y)}) rotate(${n(wobble(i + id.length) * 1.1)})`}>
            <path d={box} className={styles.nodeShade} transform="translate(1 3.5)" />
            <path d={box} className={styles.node} />
            <g transform={`translate(${-NODE_W / 2 + 9} -8)`}>
              <KindIcon kind={node.kind} size={16} />
            </g>
            <text x={-NODE_W / 2 + 30}>
              {lines.map((line, l) => (
                <tspan key={line} x={-NODE_W / 2 + 30} y={lines.length > 1 ? -3 + l * 14 : 4.5}>
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
