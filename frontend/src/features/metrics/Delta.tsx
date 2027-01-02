import styles from "./metrics.module.css";

export function Delta({ before, after }: { before: string; after: string }) {
  return (
    <span className={styles.delta}>
      {before} → <strong>{after}</strong>
    </span>
  );
}
