/** Layout for the tiny board drawing on a recent-board folder. Columns run left to right. */
export const SKETCH_W = 240;
export const SKETCH_H = 120;
/** A taller column splits in two, so 60 loose nodes stay a grid and not a thread. */
const MAX_ROWS = 5;

export interface Sketch {
  at: Map<string, { x: number; y: number }>;
  /** Box size, shared by every node. */
  w: number;
  h: number;
}

export function sketch(graph: { nodes: readonly { id: string }[]; edges: readonly { from: string; to: string }[] }): Sketch {
  const next = new Map<string, string[]>(graph.nodes.map((n) => [n.id, []]));
  const entered = new Set<string>();
  for (const e of graph.edges) {
    if (e.from === e.to || !next.has(e.to)) continue;
    next.get(e.from)?.push(e.to);
    entered.add(e.to);
  }

  // Depth-first from the entries: an edge back into the current path closes a cycle and is ignored.
  const open = new Set<string>();
  const done = new Set<string>();
  const order: string[] = [];
  const forward = new Map<string, string[]>(graph.nodes.map((n) => [n.id, []]));
  const visit = (id: string) => {
    if (done.has(id)) return;
    open.add(id);
    for (const to of next.get(id)!) {
      if (open.has(to)) continue;
      forward.get(id)!.push(to);
      visit(to);
    }
    open.delete(id);
    done.add(id);
    order.unshift(id);
  };
  for (const n of graph.nodes) if (!entered.has(n.id)) visit(n.id);
  for (const n of graph.nodes) visit(n.id);

  const column = new Map<string, number>();
  for (const id of order) {
    for (const to of forward.get(id)!) column.set(to, Math.max(column.get(to) ?? 0, (column.get(id) ?? 0) + 1));
  }
  const layers: string[][] = [];
  for (const n of graph.nodes) (layers[column.get(n.id) ?? 0] ??= []).push(n.id);

  // Order each column by where its callers sit, to cross fewer lines.
  const row = new Map<string, number>();
  const callers = (id: string) => {
    const rows = [...forward].flatMap(([from, to]) => (to.includes(id) ? [row.get(from) ?? 0] : []));
    return rows.length ? rows.reduce((a, b) => a + b, 0) / rows.length : 0;
  };
  const columns: string[][] = [];
  for (const layer of layers) {
    layer.sort((a, b) => callers(a) - callers(b));
    for (let i = 0; i < layer.length; i += MAX_ROWS) {
      const part = layer.slice(i, i + MAX_ROWS);
      part.forEach((id, r) => row.set(id, r - (part.length - 1) / 2));
      columns.push(part);
    }
  }

  const rows = Math.max(1, ...columns.map((c) => c.length));
  const cellW = Math.min(64, SKETCH_W / Math.max(1, columns.length));
  const cellH = Math.min(36, SKETCH_H / rows);
  const at = new Map<string, { x: number; y: number }>();
  columns.forEach((ids, c) => {
    for (const id of ids) {
      at.set(id, { x: SKETCH_W / 2 + (c - (columns.length - 1) / 2) * cellW, y: SKETCH_H / 2 + row.get(id)! * cellH });
    }
  });
  return { at, w: Math.min(34, cellW * 0.68), h: Math.min(23, cellH * 0.7) };
}
