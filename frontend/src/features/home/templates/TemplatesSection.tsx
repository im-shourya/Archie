import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { TEMPLATES } from "@archie/simulator";
import { Diagram } from "./Diagram";
import styles from "./templates.module.css";

const CARDS = [
  ...Object.values(TEMPLATES).map(({ id, name, description }) => ({
    id,
    name,
    description,
    href: `/b/new?template=${id}`,
    action: "Open template",
    art: <Diagram id={id} />,
  })),
  {
    id: "blank",
    name: "Start blank",
    description: "An empty board, ready for your first sentence.",
    href: "/b/new",
    action: "Open a blank board",
    art: (
      <svg viewBox="0 0 300 420" className={styles.drawing} aria-hidden>
        <path className={styles.plus} d="M150.6 186c-1.2 15 .8 31-.4 48M126 210.8c15-1.4 32 .6 48.6-.8" />
      </svg>
    ),
  },
];

/**
 * A hand of cards; hover or focus raises one. Each card is a single link holding its own words, and
 * the stylesheet does the rest without JavaScript. Without a hovering pointer they sit in a row.
 */
export function TemplatesSection() {
  return (
    <section id="templates" aria-labelledby="templates-heading" className={styles.section}>
      <h2 id="templates-heading" className={styles.heading}>
        Start from a <em>template</em>.
      </h2>
      <div className={styles.gallery}>
        <ul className={styles.stage}>
          {CARDS.map((card, i) => (
            <li key={card.id} className={styles.card} style={{ "--i": i } as CSSProperties}>
              <Link
                href={card.href}
                className={styles.link}
                aria-label={`${card.action}: ${card.name}`}
                aria-describedby={`template-${card.id}`}
              >
                <span className={styles.sheet}>{card.art}</span>
                <div className={styles.words}>
                  <h3 className={styles.name}>{card.name}</h3>
                  <div className={styles.about}>
                    <p id={`template-${card.id}`}>{card.description}</p>
                    <span className={styles.action}>
                      {card.action} <ArrowRight size={15} weight="bold" aria-hidden />
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <p className={styles.hint}>Hover a card to look closer, click to open it.</p>
      </div>
    </section>
  );
}
