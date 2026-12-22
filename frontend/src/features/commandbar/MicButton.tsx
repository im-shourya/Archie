"use client";

import { Microphone } from "@phosphor-icons/react/dist/ssr";
import styles from "./commandbar.module.css";

/** Browser-speech toggle (FR-062). Rendered only where the Web Speech API exists. */
export function MicButton({ listening, onToggle }: { listening: boolean; onToggle(): void }) {
  return (
    <button
      type="button"
      className={styles.micButton}
      aria-pressed={listening}
      aria-label="Dictate with the browser"
      title="Dictate with the browser’s speech recognition. Wispr Flow is the main way to talk to Archie."
      onClick={onToggle}
    >
      <Microphone size={18} aria-hidden />
    </button>
  );
}

/** One period of a pen wave: it ends as it starts, so two copies loop without a seam. */
const WAVE = "M0 14C4 14 5 8 9 9S14 22 19 20S25 3 31 5S38 25 44 22S50 9 55 11S62 19 67 17S74 6 80 8S90 14 96 14";

/** Shown while the browser is listening. The speech API exposes no audio level, so it only loops. */
export function VoiceLine() {
  return (
    <span className={styles.voice} aria-hidden>
      <svg width="192" height="28" viewBox="0 0 192 28">
        <path d={WAVE} />
        <path d={WAVE} transform="translate(96)" />
      </svg>
    </span>
  );
}
