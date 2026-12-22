import { SITE } from "@/lib/site";

/** Light unless the visitor picked dark. The choice is one word in localStorage; anything else counts as light. */
export type Theme = "light" | "dark";

const KEY = "archie.theme";

/** Runs inline before first paint (app/layout.tsx), so a dark visitor never sees a light flash. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${KEY}")==="dark"){document.documentElement.dataset.theme="dark";document.querySelector('meta[name="theme-color"]')?.setAttribute("content","${SITE.colors.darkBackground}")}}catch{}`;

export const currentTheme = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? SITE.colors.darkBackground : SITE.colors.background);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded.
  }
}

/** For useSyncExternalStore: calls back when data-theme changes. */
export function onThemeChange(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
