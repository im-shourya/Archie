import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site/footer/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import closing from "@/features/home/closing/closing.module.css";
import { Dithered404 } from "@/features/notfound/Dithered404";
import styles from "@/features/notfound/notfound.module.css";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className={styles.page}>
      <SiteHeader />
      <main className={styles.main}>
        <Dithered404 className={styles.hero} />
        <div className={styles.copy}>
          <h1 className={closing.title}>
            This page isn&rsquo;t on the <em>board.</em>
          </h1>
          <p>The address may be mistyped, or the page may have moved.</p>
          <div className={`${closing.actions} ${styles.actions}`}>
            <Link href="/" className={closing.primary}>
              Back home
            </Link>
            <Link href="/b/new" className={closing.secondary}>
              Start a new board
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
