import Link from "next/link";
import styles from "./closing.module.css";

/** The last word before the footer: one line and the two ways in. */
export function ClosingSection() {
  return (
    <section className={styles.closing} aria-labelledby="closing-title">
      <h2 id="closing-title" className={styles.title}>
        Find the bottleneck before it finds <em>you.</em>
      </h2>
      <div className={styles.actions}>
        <Link href="/b/new?template=three-tier" className={styles.primary}>
          Open the demo
        </Link>
        <Link href="/interview" className={styles.secondary}>
          Practice an interview
        </Link>
      </div>
    </section>
  );
}
