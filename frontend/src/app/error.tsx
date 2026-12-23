"use client";

import closing from "../features/home/closing/closing.module.css";
import styles from "../features/notfound/notfound.module.css";

/** Shown when a page throws. Also the body of global-error, so it keeps to relative imports. */
export default function ErrorScreen({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <div className={styles.copy}>
          <h1 className={closing.title}>
            Something <em>broke.</em>
          </h1>
          <p>Designs saved in this browser are still there.</p>
          <div className={`${closing.actions} ${styles.actions}`}>
            <button type="button" className={closing.primary} onClick={() => retry()}>
              Try again
            </button>
            {/* A full page load, so nothing from the broken render survives. */}
            <a href="/" className={closing.secondary}>
              Home
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
