import type { Metadata } from "next";
import type { Availability, Stats } from "@archie/evals/report";
import { SiteFooter } from "@/components/site/footer/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { ChapterRuler } from "@/features/evals/ChapterRuler";
import { report, RESULTS_URL } from "@/features/evals/data";
import styles from "@/features/evals/evals.module.css";
import paper from "@/features/home/numbers/measured.module.css";
import { ms, percent } from "@/lib/format";

export const metadata: Metadata = {
  title: "Evals",
  description:
    "How well Archie understands spoken commands, measured on a held-out test set, with latency percentiles for every tier.",
};

/** P50 … P100 in the unit that reads best for the tier (sub-ms stays in ms with decimals). */
function lat(value: number): string {
  return value < 1 ? `${value.toFixed(3)} ms` : ms(value);
}

function Ratio({ n, pass }: { n: number; pass: number }) {
  return (
    <>
      {pass}/{n} <span className={styles.muted}>({percent(n ? pass / n : 0)})</span>
    </>
  );
}

/** One split's paper strip. The panel is aria-hidden: the table under it holds the same figures. */
function Strip({ split, result }: { split: "Dev" | "Test"; result?: { n: number; pass: number } }) {
  return (
    <div className={styles.strip} data-split={split}>
      <span>{split}</span>
      <span className={styles.track}>
        {result && <span className={styles.bar} style={{ width: `${result.n ? (100 * result.pass) / result.n : 0}%` }} />}
      </span>
      <span className={styles.num}>{result ? <Ratio {...result} /> : "–"}</span>
    </div>
  );
}

const SECTIONS: [string, string][] = [
  ["headline", "Headline"],
  ["categories", "By category"],
  ["latency", "Latency"],
  ["misses", "Misses"],
  ["runs", "Runs"],
];

const STAT_COLUMNS: (keyof Stats)[] = ["p50", "p70", "p95", "p99", "p100"];

export default function EvalsPage() {
  const { headline, dev, fastPath, availability, categories, latency, misses, runs } = report;
  const warm = latency.find((l) => l.tier === "AI command (warm)");
  const splits: [string, Availability][] = [
    ["Test", availability.test],
    ...(availability.dev ? [["Dev", availability.dev] as [string, Availability]] : []),
  ];
  const tiles = [
    { art: paper.accuracy, label: "Task accuracy, held-out test", value: percent(headline.taskAccuracy), detail: `${headline.cases} cases · target ≥ 90%` },
    { art: paper.actions, label: "False actions", value: percent(headline.falseActionRate), detail: "acted when it should have asked · target ≤ 2%" },
    { art: paper.fast, label: "Right kind of response", value: percent(headline.kindAccuracy), detail: "edit, ask, confirm, answer or decline" },
    ...(warm ? [{ art: paper.ai, label: "AI command, warm P50", value: lat(warm.stats.p50), detail: `P95 ${lat(warm.stats.p95)} · N = ${warm.stats.n}` }] : []),
  ];

  return (
    <div className={styles.page}>
      <SiteHeader current="/evals" />

      <div className={styles.frame}>
        <ChapterRuler sections={SECTIONS} />
        <main className={styles.main}>
          <header className={styles.intro}>
            <h1 id="headline" className={styles.title}>Evals</h1>
            <p className={styles.lead}>
              Every spoken command goes through the same path as in the app: the local fast path, then the AI tier, then
              the guardrails and the graph engine. Each case checks the resulting board, not the wording. The test split
              is held out: it never drove a prompt change. Numbers come straight from the committed{" "}
              <a href={RESULTS_URL}>result files</a>.
            </p>
          </header>

          <ul className={`${paper.cards} ${styles.tiles}`} aria-label="Headline results">
            {tiles.map((t) => {
              const [number, unit] = t.value.split(" ");
              return (
                <li key={t.label} className={paper.item}>
                  <span>
                    <span className={paper.name}>{t.label}</span>
                    <span className={paper.line}>{t.detail}</span>
                  </span>
                  <span className={`${paper.card} ${t.art}`}>
                    <span className={paper.number}>
                      {number}
                      {unit && <span className={paper.unit}> {unit}</span>}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>

          <section className={styles.section} aria-labelledby="categories">
            <h2 id="categories">By category</h2>
            <div className={styles.panel} aria-hidden="true">
              <div className={styles.axis}>
                <span>
                  <span>0%</span>
                  <span>50%</span>
                  <span>100%</span>
                </span>
              </div>
              {categories.map((c) => (
                <div key={c.category} className={styles.row}>
                  <span className={styles.category}>{c.category}</span>
                  <div>
                    <Strip split="Dev" result={c.dev} />
                    <Strip split="Test" result={c.test} />
                  </div>
                </div>
              ))}
            </div>
            <div className={styles.scroll} tabIndex={0} role="region" aria-labelledby="categories">
              <table className={styles.table}>
                <caption className={styles.caption}>Cases passed per category, dev and held-out test splits</caption>
                <thead>
                  <tr>
                    <th scope="col">Category</th>
                    <th scope="col">Dev</th>
                    <th scope="col">Test</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={c.category}>
                      <th scope="row">{c.category}</th>
                      <td className={styles.num}>{c.dev ? <Ratio {...c.dev} /> : "–"}</td>
                      <td className={styles.num}>{c.test ? <Ratio {...c.test} /> : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className={styles.facts}>
              {dev && (
                <>
                  <dt>Dev split</dt>
                  <dd>
                    {percent(dev.taskAccuracy)} task accuracy over {dev.cases} cases, {percent(dev.falseActionRate)} false
                    actions
                  </dd>
                </>
              )}
              {splits.map(([split, a]) => (
                <div key={split} className={styles.factRow}>
                  <dt>{split}: answered vs. no answer</dt>
                  <dd>
                    {a.answered} of {a.cases} got an answer; {a.answered ? percent(a.correct / a.answered) : "–"} of
                    those were right.
                    {a.noAnswer > 0 && ` ${a.noAnswer} timed out or hit a provider outage on the free tier.`}
                  </dd>
                </div>
              ))}
              <dt>Over-clarify (asked when it should have acted)</dt>
              <dd>{percent(headline.overClarifyRate)} on test</dd>
              {fastPath && (
                <>
                  <dt>Fast path alone (no AI)</dt>
                  <dd>
                    handles {percent(fastPath.coverage)} of {fastPath.cases} cases with {percent(fastPath.precision)}{" "}
                    precision; it abstains rather than guess
                  </dd>
                </>
              )}
            </dl>
          </section>

          <section className={styles.section} aria-labelledby="latency">
            <h2 id="latency">Latency</h2>
            <div className={styles.scroll} tabIndex={0} role="region" aria-labelledby="latency">
              <table className={styles.table}>
                <caption className={styles.caption}>Percentiles per tier; P100 is the slowest run, never trimmed</caption>
                <thead>
                  <tr>
                    <th scope="col">Tier</th>
                    <th scope="col">Source</th>
                    <th scope="col">N</th>
                    {STAT_COLUMNS.map((k) => (
                      <th key={k} scope="col">
                        {k.toUpperCase()}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {latency.map((l) => (
                    <tr key={`${l.tier}-${l.source}`}>
                      <th scope="row">{l.tier}</th>
                      <td>{l.source}</td>
                      <td className={styles.num}>{l.stats.n.toLocaleString("en-US")}</td>
                      {STAT_COLUMNS.map((k) => (
                        <td key={k} className={styles.num}>
                          {lat(l.stats[k])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={styles.note}>
              AI timings run on free tiers (a Gemini model ladder with Groq as the fallback), so the tail includes
              failovers between providers.
            </p>
          </section>

          <section className={styles.section} aria-labelledby="misses">
            <h2 id="misses">Misses</h2>
            {misses.length === 0 ? (
              <p className={styles.note}>No failing cases in these runs.</p>
            ) : (
              <ul className={styles.misses}>
                {misses.map((m) => (
                  <li key={`${m.split}-${m.id}`}>
                    <code>{m.id}</code> <span className={styles.muted}>({m.split})</span>: expected {m.expected}, {m.reason}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.section} aria-labelledby="runs">
            <h2 id="runs">Runs</h2>
            <div className={styles.scroll} tabIndex={0} role="region" aria-labelledby="runs">
              <table className={styles.table}>
                <caption className={styles.caption}>Where each number comes from</caption>
                <thead>
                  <tr>
                    <th scope="col">Run</th>
                    <th scope="col">Cases</th>
                    <th scope="col">Accuracy</th>
                    <th scope="col">False actions</th>
                    <th scope="col">Date</th>
                    <th scope="col">Commit</th>
                    <th scope="col">Prompt</th>
                    <th scope="col">Models</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.label}>
                      <th scope="row">{r.label}</th>
                      <td className={styles.num}>{r.cases}</td>
                      <td className={styles.num}>{percent(r.taskAccuracy)}</td>
                      <td className={styles.num}>{percent(r.falseActionRate)}</td>
                      <td>{r.date}</td>
                      <td>
                        <code>{r.commit}</code>
                      </td>
                      <td>
                        <code>{r.promptHash}</code>
                      </td>
                      <td className={styles.models}>{r.model}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={styles.note}>
              Method: <a href="https://github.com/im-shourya/Archie/blob/main/docs/22-evaluation.md">evaluation</a> ·{" "}
              <a href="https://github.com/im-shourya/Archie/blob/main/docs/23-eval-dataset.md">dataset</a> ·{" "}
              <a href="https://github.com/im-shourya/Archie/blob/main/docs/24-latency-benchmark.md">latency</a>
            </p>
          </section>
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}
