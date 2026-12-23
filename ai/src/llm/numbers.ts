import { CATALOG } from "@archie/simulator";

/**
 * Checks the numbers in model-written text against the text the model was given. Whole values are
 * compared, rounded to the decimals shown, so "6" never passes because "612" is somewhere.
 */

interface Quantity {
  text: string;
  /** In base units: percentages as fractions, seconds as ms, k and M multiplied out. */
  value: number;
  /** Half of the last digit shown, in the same base. */
  slack: number;
  /** Claims something measured: it carries a unit, "$" or "ρ". */
  measured: boolean;
}

// Digits glued to a word are names (p99, r1, pg-2); "x30" is the one multiplier written that way.
const NUMBER = /(?<![\d.]|(?![x×])\p{L}|\p{L}[x×_]|\p{L}-)(\d+(?:\.\d+)?)/gu;
const UNIT = /^(?:(k|M)(?!\p{L}))?\s?(%|ms(?!\p{L})|s(?!\p{L})|rps|qps|(?:requests|reads|writes|req|msg)?\/(?:s|mo)(?!\p{L}))?/u;
const BEFORE = /(?:\$|(?:ρ|rho)\s*(?:=|≈|of|at|is)?\s*)$/i;

function quantities(text: string): Quantity[] {
  const plain = text.replace(/(\d),(?=\d{3})/g, "$1");
  return [...plain.matchAll(NUMBER)].map((m) => {
    const digits = m[1]!;
    const [matched, scale, unit] = UNIT.exec(plain.slice(m.index + digits.length))!;
    const multiplier = scale === "k" ? 1_000 : scale === "M" ? 1_000_000 : 1;
    const factor = multiplier * (unit === "%" ? 0.01 : unit === "s" ? 1_000 : 1);
    const decimals = digits.split(".")[1]?.length ?? 0;
    return {
      text: digits + matched.trimEnd(),
      value: Number(digits) * factor,
      slack: (factor * 10 ** -decimals) / 2,
      measured: unit !== undefined || BEFORE.test(plain.slice(0, m.index)),
    };
  });
}

/** Numbers in `message` that `source` does not contain. `measuredOnly` ignores plain counts. */
export function unsupportedNumbers(message: string, source: string, measuredOnly = false): string[] {
  const known = quantities(source).map((q) => q.value);
  return quantities(message)
    .filter((q) => !measuredOnly || q.measured)
    .filter((q) => !known.some((v) => Math.abs(v - q.value) <= q.slack * (1 + 1e-9)))
    .map((q) => q.text);
}

/** Catalog defaults: numbers the model knows from its instructions, not from the board. */
export const CATALOG_FACTS: string = Object.values(CATALOG)
  .flatMap((c) => [
    ...[c.capacityRps, c.readCapacity, c.writeCapacity].filter((n) => n !== undefined).map((n) => `${n} rps`),
    `${c.latencyMs} ms`,
    `$${c.costPerReplica}`,
    ...(c.initialProps.hitRate === undefined ? [] : [`${c.initialProps.hitRate}`]),
  ])
  .join("; ");
