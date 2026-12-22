import Link from "next/link";
import { OpenFile } from "./OpenFile";
import styles from "./home.module.css";

/** Archie's name as a hairline outline, behind the paper. */
function Outline() {
  return (
    <svg className={styles.outline} viewBox="0 0 1441 269" aria-hidden="true" focusable="false">
      <path d="M1 268 96 1h78l95 267h-84l-17-52h-66l-17 52ZM135 72l-24 78h48Z" />
      <path d="M299 1h142a84 84 0 0 1 34 162l58 105h-92l-50-92h-8v92h-84ZM383 72h50a20 20 0 0 1 0 40h-50Z" />
      <path d="M822 92a134 134 0 1 0 0 86l-79-26a52 52 0 1 1 0-34Z" />
      <path d="M852 1h84v95h82V1h84v267h-84v-96h-82v96h-84Z" />
      <path d="M1132 1h84v267h-84Z" />
      <path d="M1246 1h194v73h-110v24h100v72h-100v25h110v73h-194Z" />
    </svg>
  );
}

/**
 * The home hero: a sky with torn sheets of paper (public/home/paper-*.webp, chosen per theme in
 * home.module.css).
 */
export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.art} aria-hidden="true">
        <div className={styles.cloudLeft} />
        <div className={styles.cloudRight} />
        <div className={styles.collage}>
          <Outline />
          <div className={styles.sheetPage} />
          <div className={styles.sheetPeri} />
          <div className={styles.sheetInk} />
          <div className={styles.sheetGrey} />
          <div className={styles.sheetButter} />
          <div className={styles.sheetPhone} />
        </div>
      </div>

      <div className={styles.copy}>
        <h1 id="hero-title" className={styles.title}>
          <span>Talk through a system.</span>{" "}
          <span>
            <span>Watch it run.</span>{" "}
            <span>
              Watch it <em>break.</em>
            </span>
          </span>
        </h1>
        <Link href="/b/new?template=three-tier" className={styles.glass}>
          Open the 50k rps demo
        </Link>
        <p className={styles.quiet}>
          <Link href="/b/new">New board</Link>
          <Link href="/interview">Practice interview</Link>
          <OpenFile />
        </p>
      </div>
    </section>
  );
}
