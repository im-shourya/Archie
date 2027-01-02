import type { Metadata } from "next";
import Link from "next/link";
import { PROBLEM_LIST } from "@archie/simulator";
import { CHALLENGE_LIST } from "@archie/simulator/challenges";
import { SiteFooter } from "@/components/site/footer/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import home from "@/features/home/home.module.css";
import { compact } from "@/lib/format";
import styles from "./interview.module.css";

/** Problem picker (F-10, docs/design §5.1). Static: the bank ships with the app. */

export const metadata: Metadata = {
  title: "Practice an interview",
  description:
    "Design a system by voice against real requirements; the simulator checks your SLOs live.",
  robots: { index: false },
};

const percent = (f: number) => `${String(Math.round(f * 100_000) / 1000)}%`;

export default function InterviewPage() {
  return (
    <div className={home.page}>
      <SiteHeader current="/interview" />
      <main className={styles.main}>
        <h1 className={styles.heading}>
          Practice a <span>system-design</span> <em>interview</em>
        </h1>
        <p className={styles.lede}>
          Pick a problem. The requirements set the load, the simulator checks your SLOs as you
          design by voice, and an interviewer asks one question at a time. Finish for a scorecard.
        </p>
        <ul className={styles.grid} aria-label="Problems">
          {PROBLEM_LIST.map((p) => {
            // The words after "Design a" are the accent.
            const lead = /^Design (a )?/.exec(p.title)?.[0] ?? "";
            return (
              <li key={p.id}>
                <Link href={`/b/new?problem=${p.id}`} className={styles.card}>
                  <span className={styles.tab} data-difficulty={p.difficulty}>
                    {p.difficulty}
                  </span>
                  <span className={styles.title}>
                    {lead}
                    <em>{p.title.slice(lead.length)}</em>
                  </span>
                  <dl className={styles.reqs}>
                    <div>
                      <dt>Peak</dt>
                      <dd>{compact(p.requirements.peakRps)} rps</dd>
                    </div>
                    <div>
                      <dt>Reads</dt>
                      <dd>{Math.round(p.requirements.readRatio * 100)}%</dd>
                    </div>
                    <div>
                      <dt>Read p99</dt>
                      <dd>{p.requirements.p99Ms} ms</dd>
                    </div>
                    <div>
                      <dt>Availability</dt>
                      <dd>{percent(p.requirements.availability)}</dd>
                    </div>
                  </dl>
                </Link>
              </li>
            );
          })}
        </ul>
        <section id="challenges" className={styles.challenges} aria-labelledby="challenges-title">
          <h2 id="challenges-title" className={styles.subheading}>
            Fix a broken system
          </h2>
          <p className={styles.lede}>
            Each design has something wrong with it. Find the cause and repair it within the budget.
            The simulator checks your fix, and there are three hints if you get stuck.
          </p>
          <ul className={`${styles.grid} ${styles.pairs}`} aria-label="Challenges">
            {CHALLENGE_LIST.map((c) => (
              <li key={c.id}>
                <Link href={`/b/new?challenge=${c.id}`} className={styles.card}>
                  <span className={styles.tab} data-difficulty={c.difficulty}>
                    {c.difficulty}
                  </span>
                  <span className={styles.title}>{c.title}</span>
                  <span className={styles.brief}>{c.brief}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
