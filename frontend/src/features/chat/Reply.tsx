import Link from "next/link";
import { parseInline, type Inline } from "../../lib/markdown";
import { createPen, replyBlocks } from "./pen";
import styles from "./chat.module.css";

/** Archie's reply as React elements (never HTML), with the pen marks. */
export function Reply({ text, labels }: { text: string; labels: readonly string[] }) {
  const pen = createPen(labels);

  const marked = (value: string) =>
    pen(value).map((piece, i) =>
      piece.mark === "name" ? (
        <mark key={i} className={styles.marker}>
          {piece.text}
        </mark>
      ) : piece.mark === "number" ? (
        <span key={i} className={styles.circled}>
          {piece.text}
          {/* Drawn by hand: the loop overshoots where it closes. */}
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden>
            <path d="M58 4C30 1 4 9 3 21c-1 11 22 17 49 16 27-1 46-8 45-19C96 7 72 2 40 7" />
          </svg>
        </span>
      ) : (
        piece.text
      ),
    );

  const inline = (nodes: Inline[]): React.ReactNode =>
    nodes.map((node, i) => {
      if (node.type === "text") return <span key={i}>{marked(node.text)}</span>;
      if (node.type === "strong") return <strong key={i}>{inline(node.children)}</strong>;
      if (node.type === "code") return <code key={i}>{node.text}</code>;
      return node.href.startsWith("/") ? (
        <Link key={i} href={node.href}>
          {inline(node.children)}
        </Link>
      ) : (
        <a key={i} href={node.href} target="_blank" rel="noopener noreferrer">
          {inline(node.children)}
        </a>
      );
    });

  return replyBlocks(text).map((block, i) =>
    block.type === "list" ? (
      <ul key={i}>
        {block.items.map((item, j) => (
          <li key={j}>{inline(parseInline(item))}</li>
        ))}
      </ul>
    ) : (
      <p key={i}>{inline(parseInline(block.text))}</p>
    ),
  );
}
