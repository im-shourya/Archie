import Link from "next/link";
import { Wordmark } from "@/components/brand/LogoMark";
import { SITE } from "@/lib/site";
import { SiteMenu } from "./SiteMenu";
import { ThemeSwitch } from "./ThemeSwitch";
import styles from "./site.module.css";

/*
 * Each link has its own pen loop, drawn by hand in a box about as wide as the padded label and
 * 34 units high, so the SVG renders near 1:1 and the stroke is never visibly stretched.
 * `vector-effect` is avoided on purpose: it breaks the `pathLength` dash used to draw the loop.
 */
const LINKS = [
  {
    href: "/interview",
    label: "Interview",
    width: 88,
    loop: "M21 6.5C40 1.5 72 2.5 82 10.5C91 19 74 29.5 48 31C22 32.5 2.5 27 3 18C3.5 8.5 28 3.5 55 4.5C62 4.8 68 6 72 8",
  },
  {
    href: "/#templates",
    label: "Templates",
    width: 98,
    loop: "M80 7.5C60 1.5 20 2 7 11.5C-3 20 15 30.5 47 31C76 31.5 97 25 95 15.5C93 6.5 66 2.5 39 4.5C32 5 26 6.5 21 9",
  },
  {
    href: "/evals",
    label: "Evals",
    width: 62,
    loop: "M12 26.5C1 21 0 11 14 5.5C27 1 50 2.5 57.5 11C64 20 51 30 33 31C17 32 5 26.5 4.5 17C4.3 13 6 9.5 9 7",
  },
  {
    href: SITE.repo,
    label: "GitHub",
    width: 74,
    loop: "M56 4.5C70 8.5 75 17.5 66 24.5C55 32 25 33 11 27C-1 21 1 10 17 5.5C32 1.5 55 2.5 66 10C68 11.5 69.5 13.5 70 16",
  },
];

/**
 * Site navigation for the marketing and reading pages: a translucent pill pinned near the top. A
 * pen loop circles the current page at rest, and any other link while it is hovered or focused.
 * The board has its own.
 */
export function SiteHeader({ current }: { current?: string }) {
  const currentOf = (href: string) => (href === current ? ("page" as const) : undefined);
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" className={styles.brand} aria-label="Archie home">
          <Wordmark size={24} />
        </Link>
        <nav aria-label="Site" className={styles.nav}>
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={currentOf(l.href)}>
              {l.label}
              <svg
                className={styles.loop}
                viewBox={`0 0 ${l.width} 34`}
                preserveAspectRatio="none"
                aria-hidden="true"
                focusable="false"
              >
                <path d={l.loop} pathLength={1} />
              </svg>
            </Link>
          ))}
        </nav>
        <div className={styles.account}>
          <ThemeSwitch />
          <Link href="/b/new?template=three-tier" className={styles.cta}>
            Try the demo
          </Link>
          <SiteMenu>
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} aria-current={currentOf(l.href)}>
                {l.label}
              </Link>
            ))}
          </SiteMenu>
        </div>
      </div>
    </header>
  );
}
