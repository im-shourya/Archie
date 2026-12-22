/** Pen marks for a chat reply: which words get the marker and which numbers get circled. Pure. */

export type Piece = { text: string; mark?: "name" | "number" };

/** A metric: a load figure (ρ 1.40), money, or a number with a unit or %. */
const NUMBER = String.raw`(?<![\p{L}\p{N}_.,])(?:ρ\s?=?\s?\d+(?:\.\d+)?|\$\d+(?:[.,]\d+)*[kKMB]?|\d+(?:[.,]\d+)*(?:\s?%|\s?(?:[kKM]\s?)?(?:rps|RPS|qps|QPS|rpm|(?:req|requests|reads|writes|msg)\/s)(?![\p{L}\p{N}])|\s?(?:ms|µs|s|seconds?|[KMGT]B|[MG]bps)(?![\p{L}\p{N}])))`;
const MAX_CIRCLED = 2;

/**
 * One marker per reply: call it on each run of text in reading order. It highlights the first mention
 * of each component label and circles the first two numbers.
 */
export function createPen(labels: readonly string[]): (text: string) => Piece[] {
  // "Postgres (primary)" is also written "Postgres".
  const names = [...new Set(labels.flatMap((l) => [l, l.replace(/\s*\(.*\)\s*$/, "")]))]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const name = names.length ? String.raw`|(?<![\p{L}\p{N}_])(?<name>${names.join("|")})(?![\p{L}\p{N}_])` : "";
  // The flag "i" is for the labels; units stay as written because they are spelled out above.
  const find = new RegExp(`(?<number>${NUMBER})${name}`, "giu");
  const seen = new Set<string>();
  let circled = 0;

  return (text) => {
    const out: Piece[] = [];
    let last = 0;
    for (const m of text.matchAll(find)) {
      const mark = m.groups!.number ? "number" : "name";
      if (mark === "number") {
        if (circled === MAX_CIRCLED) continue;
        circled++;
      } else {
        if (seen.has(m[0].toLowerCase())) continue;
        seen.add(m[0].toLowerCase());
      }
      if (m.index > last) out.push({ text: text.slice(last, m.index) });
      out.push({ text: m[0], mark });
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ text: text.slice(last) });
    return out;
  };
}

export type ReplyBlock = { type: "text"; text: string } | { type: "list"; items: string[] };

/** Bullet lines become lists; everything else keeps its own line breaks. */
export function replyBlocks(reply: string): ReplyBlock[] {
  const blocks: ReplyBlock[] = [];
  for (const line of reply.replace(/\r\n/g, "\n").split("\n")) {
    const item = /^\s*[-*•] (.*)$/.exec(line)?.[1];
    const last = blocks.at(-1);
    if (item !== undefined) {
      if (last?.type === "list") last.items.push(item);
      else blocks.push({ type: "list", items: [item] });
    } else {
      const text = line.replace(/^#{1,6} /, "");
      if (last?.type === "text") last.text += `\n${text}`;
      else blocks.push({ type: "text", text });
    }
  }
  return blocks.flatMap<ReplyBlock>((b) => {
    if (b.type === "list") return [b];
    const text = b.text.replace(/^\n+|\s+$/g, "");
    return text ? [{ ...b, text }] : [];
  });
}
