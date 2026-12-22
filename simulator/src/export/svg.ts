import { CATALOG, FAMILY, FOLDER_RADIUS, folderFlap, type Family, type Graph } from "../graph";
import type { SimResult, SimStatus } from "../sim";

/**
 * A standalone SVG of the board (FR-043) from the canvas's laid-out boxes. Drawn by our own code
 * instead of screenshotting the DOM: no extra library, the light palette for documents, and every
 * label XML-escaped (T-05). PNG export draws this SVG onto a canvas.
 */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The light theme's colours (frontend: app/globals.css, board/board.module.css), fixed so exports look the same everywhere. */
const PALETTE = {
  background: "#fcf9f7",
  text: "#030302",
  muted: "#54504c",
  edge: "#8f8780",
  status: {
    healthy: "#1e7a58",
    warm: "#925b00",
    hot: "#ab4716",
    saturated: "#c0283a",
    down: "#67625d",
    idle: "#cfccc2",
  } satisfies Record<SimStatus, string>,
  /** Per family: the folder's back sheet, its front flap and the type label's text. */
  family: {
    users: ["#a8a097", "#ebe5de", "#5a554f"],
    edge: ["#a273f2", "#e4d5ff", "#6431b8"],
    compute: ["#5a90f5", "#cfe0ff", "#2349ad"],
    data: ["#3dbb82", "#c4efd6", "#0f6240"],
    async: ["#ffd52e", "#fff0a0", "#665000"],
    outside: ["#cfc8c0", "#f8f4f0", "#5a554f"],
  } satisfies Record<Family, [string, string, string]>,
  down: ["#a59e97", "#f4efeb", "#54504c"] satisfies [string, string, string],
  overloadedFlap: "#f9eced",
};

const PAD = 32;
const TITLE = 40;
/** Room above each card for its type label. */
const LABEL = 24;
/** Characters of a name that fit on one line beside the folder's notch. */
const NAME_CHARS = 14;

export function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
}

/** The name on one or two lines, like the card. */
function nameLines(name: string): string[] {
  if (name.length <= NAME_CHARS) return [name];
  const space = name.lastIndexOf(" ", NAME_CHARS);
  const cut = space > 0 ? space : NAME_CHARS;
  const rest = name.slice(cut).trim();
  return [name.slice(0, cut), rest.length > NAME_CHARS + 2 ? `${rest.slice(0, NAME_CHARS + 1)}…` : rest];
}

const fmt = (n: number) => String(Math.round(n * 10) / 10);

/** A smooth curve between two cards: side to side, or bottom to top when the board runs downwards. */
function curve(a: Box, b: Box): string {
  const down = b.y - (a.y + a.height) > Math.abs(b.x - a.x);
  const [x1, y1] = down ? [a.x + a.width / 2, a.y + a.height] : [a.x + a.width, a.y + a.height / 2];
  const [x2, y2] = down ? [b.x + b.width / 2, b.y] : [b.x, b.y + b.height / 2];
  const bend = Math.max(40, Math.abs(down ? y2 - y1 : x2 - x1) / 2);
  const [dx, dy] = down ? [0, bend] : [bend, 0];
  return `M${fmt(x1)} ${fmt(y1)}C${fmt(x1 + dx)} ${fmt(y1 + dy)} ${fmt(x2 - dx)} ${fmt(y2 - dy)} ${fmt(x2)} ${fmt(y2)}`;
}

export function toSvg(graph: Graph, layout: Readonly<Record<string, Box>>, sim: SimResult, title: string): string {
  const placed = graph.nodes.filter((n) => layout[n.id]);
  const boxes = placed.map((n) => layout[n.id]!);
  const minX = Math.min(0, ...boxes.map((b) => b.x));
  const minY = Math.min(0, ...boxes.map((b) => b.y));
  const maxX = Math.max(240, ...boxes.map((b) => b.x + b.width));
  const maxY = Math.max(0, ...boxes.map((b) => b.y + b.height));
  const ox = PAD - minX;
  const oy = PAD + TITLE + LABEL - minY;
  const width = maxX - minX + PAD * 2;
  const height = maxY - minY + PAD * 2 + TITLE + LABEL;
  const at = (b: Box): Box => ({ ...b, x: b.x + ox, y: b.y + oy });

  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}" height="${fmt(height)}" viewBox="0 0 ${fmt(width)} ${fmt(height)}" font-family="IBM Plex Sans, Helvetica, Arial, sans-serif">`,
    `<title>${escapeXml(title)}</title>`,
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${PALETTE.edge}"/></marker></defs>`,
    `<rect width="100%" height="100%" fill="${PALETTE.background}"/>`,
    `<text x="${PAD}" y="${PAD + 16}" font-size="18" font-weight="600" fill="${PALETTE.text}">${escapeXml(title)}</text>`,
  ];

  for (const e of graph.edges) {
    const a = layout[e.from];
    const b = layout[e.to];
    if (!a || !b) continue;
    const from = at(a);
    const to = at(b);
    const dash = e.kind === "async" ? ` stroke-dasharray="6 4"` : e.kind === "replication" ? ` stroke-dasharray="2 4"` : "";
    out.push(
      `<path d="${curve(from, to)}" fill="none" stroke="${PALETTE.edge}" stroke-width="2"${dash} marker-end="url(#arrow)"/>`,
    );
  }

  for (const n of placed) {
    const b = at(layout[n.id]!);
    const m = sim.nodes[n.id];
    const status: SimStatus = n.status === "down" ? "down" : (m?.status ?? "idle");
    const colour = PALETTE.status[status];
    const [back, flap, ink] = status === "down" ? PALETTE.down : PALETTE.family[FAMILY[n.kind]];
    const overloaded = status === "saturated";
    const loaded = overloaded || status === "warm" || status === "hot";
    const type = CATALOG[n.kind].displayName;
    const instances = [n.props.replicas > 1 ? `×${n.props.replicas}` : "", (n.props.shards ?? 1) > 1 ? `${n.props.shards} shards` : ""].filter(Boolean).join(" · ");
    const detail = n.status === "down" ? "down" : m ? `ρ ${m.rho.toFixed(2)} · ${status}` : "";
    const external = n.kind === "external";
    const outline = loaded || status === "down" ? colour : external ? ink : back;
    const stroke = overloaded ? 4 : loaded ? 3 : 2;
    const dash = status === "down" ? ` stroke-dasharray="6 4"` : external ? ` stroke-dasharray="0.1 4" stroke-linecap="round"` : "";
    const bottom = b.y + b.height;
    out.push(
      `<g data-node="${escapeXml(n.id)}">`,
      // More than one instance: a second sheet behind the folder.
      ...(n.props.replicas > 1 ? [`<rect x="${fmt(b.x)}" y="${fmt(b.y)}" width="${fmt(b.width)}" height="${fmt(b.height)}" rx="${FOLDER_RADIUS}" fill="${flap}" stroke="${outline}" transform="rotate(2.5 ${fmt(b.x)} ${fmt(b.y)})"/>`] : []),
      `<rect x="${fmt(b.x - stroke / 2)}" y="${fmt(b.y - stroke / 2)}" width="${fmt(b.width + stroke)}" height="${fmt(b.height + stroke)}" rx="${FOLDER_RADIUS + stroke / 2}" fill="${back}" stroke="${outline}" stroke-width="${stroke}"${dash}/>`,
      `<path transform="translate(${fmt(b.x)} ${fmt(b.y)})" d="${folderFlap(b.width, b.height)}" fill="${overloaded ? PALETTE.overloadedFlap : flap}"/>`,
      `<rect x="${fmt(b.x)}" y="${fmt(b.y - LABEL)}" width="${fmt(type.length * 7 + 14)}" height="20" rx="7" fill="${flap}"/>`,
      `<text x="${fmt(b.x + 8)}" y="${fmt(b.y - LABEL + 14.5)}" font-size="12" font-weight="600" fill="${ink}">${escapeXml(type)}</text>`,
      ...nameLines(n.label).map(
        (line, i) => `<text x="${fmt(b.x + 12)}" y="${fmt(b.y + 30 + i * 18)}" font-size="15" font-weight="600" fill="${PALETTE.text}">${escapeXml(line)}</text>`,
      ),
      ...(instances ? [`<text x="${fmt(b.x + b.width - 12)}" y="${fmt(bottom - 29)}" font-size="13" font-weight="600" text-anchor="end" fill="${PALETTE.text}">${escapeXml(instances)}</text>`] : []),
      ...(detail ? [`<text x="${fmt(b.x + 12)}" y="${fmt(bottom - 12)}" font-size="14" font-weight="600" fill="${overloaded ? colour : PALETTE.text}">${escapeXml(detail)}</text>`] : []),
      `</g>`,
    );
  }
  out.push("</svg>");
  return out.join("\n") + "\n";
}
