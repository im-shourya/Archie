"use client";

import { useEffect, useState } from "react";
import styles from "./evals.module.css";

/** Sticky section index; client-side only so the section being read can be marked. */
export function ChapterRuler({ sections }: { sections: [id: string, label: string][] }) {
  const [current, setCurrent] = useState(sections[0]?.[0]);

  useEffect(() => {
    const update = () => {
      // The last heading above the upper third of the window is the section being read.
      const line = window.innerHeight / 3;
      const passed = sections.filter(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? line) < line);
      setCurrent((passed.at(-1) ?? sections[0])?.[0]);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [sections]);

  return (
    <nav className={styles.ruler} aria-label="Sections">
      <ol>
        {sections.map(([id, label]) => (
          <li key={id}>
            <a href={`#${id}`} aria-current={id === current ? "location" : undefined}>
              {label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
