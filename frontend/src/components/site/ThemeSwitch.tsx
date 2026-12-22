"use client";

import { Moon, Sun } from "@phosphor-icons/react/dist/ssr";
import { setTheme } from "@/lib/theme";
import { useTheme } from "@/lib/useTheme";
import styles from "./site.module.css";

export function ThemeSwitch() {
  const dark = useTheme() === "dark";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark theme"
      className={styles.theme}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      {/* Both icons are in the page and CSS shows one, so the right one is there before hydration. */}
      <Sun size={18} aria-hidden />
      <Moon size={18} aria-hidden />
    </button>
  );
}
