import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { report } from "@/features/evals/data";
import { ms, percent } from "@/lib/format";
import styles from "./measured.module.css";

/** Real numbers from the committed eval and bench results (the same source as /evals). */
function measured() {
  const fast = report.latency.find((l) => l.tier.startsWith("Fast path"));
  const ai = report.latency.find((l) => l.tier === "AI command (warm)");
  return [
    {
      art: styles.accuracy,
      value: percent(report.headline.taskAccuracy),
      name: "Understood",
      line: `of ${report.headline.cases} held-out spoken commands`,
    },
    {
      art: styles.actions,
      value: percent(report.headline.falseActionRate),
      name: "False actions",
      line: "it asks instead of guessing",
    },
    // Sub-millisecond: three decimals, as on /evals ("0.006 ms", not "0.0 ms").
    ...(fast
      ? [
          {
            art: styles.fast,
            value: fast.stats.p50 < 1 ? `${fast.stats.p50.toFixed(3)} ms` : ms(fast.stats.p50),
            name: "Fast path",
            line: "to apply a simple command, locally",
          },
        ]
      : []),
    ...(ai
      ? [
          {
            art: styles.ai,
            value: ms(ai.stats.p50),
            name: "AI tier",
            line: `median over ${ai.stats.n} test commands`,
          },
        ]
      : []),
  ];
}

export function MeasuredSection() {
  return (
    <section aria-labelledby="measured-heading" className={styles.section}>
      <h2 id="measured-heading" className={styles.heading}>
        Measured, not <em>claimed.</em>
      </h2>
      <p className={styles.sub}>Straight from the committed eval and bench results.</p>
      <dl className={styles.cards}>
        {measured().map((m) => {
          const [number, unit] = m.value.split(" ");
          return (
            <div key={m.name} className={styles.item}>
              <dt>
                <span className={styles.name}>{m.name}</span>
                <span className={styles.line}>{m.line}</span>
              </dt>
              <dd className={`${styles.card} ${m.art}`}>
                <span className={styles.number}>
                  {number}
                  {unit && <span className={styles.unit}> {unit}</span>}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
      <p className={styles.more}>
        <Link href="/evals">
          Every run, case and percentile on the evals page <ArrowUpRight size={14} aria-hidden />
        </Link>
      </p>
    </section>
  );
}
