"use client";

import { useRef, type ReactNode } from "react";
import { List } from "@phosphor-icons/react/dist/ssr";
import styles from "./site.module.css";

/** The phone menu: a native disclosure that also closes on Escape and when a link is chosen. */
export function SiteMenu({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => ref.current?.removeAttribute("open");
  return (
    <details
      ref={ref}
      className={styles.menu}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        close();
        ref.current?.querySelector("summary")?.focus();
      }}
      onClick={(e) => {
        if ((e.target as Element).closest("a")) close();
      }}
    >
      <summary aria-label="Menu">
        <List size={22} aria-hidden />
      </summary>
      <nav aria-label="Site">{children}</nav>
    </details>
  );
}
