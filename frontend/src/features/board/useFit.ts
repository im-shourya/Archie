"use client";

import { useCallback } from "react";
import { useReactFlow } from "@xyflow/react";
import { useCompactLayout } from "./useCompactLayout";

/** Height of the bottom sheet's peek on phones (docs/33 Step 3). */
export const SHEET_PEEK_PX = 88;

/** On larger screens the canvas runs under the floating chrome: measure what each side covers. */
function desktopPadding() {
  const main = document.querySelector("[data-screen] > main");
  const above = main?.previousElementSibling?.getBoundingClientRect().bottom ?? 0;
  const side = main?.querySelector("aside")?.offsetWidth ?? 0;
  const below = document.querySelector<HTMLElement>("[data-bottom-bar]")?.offsetHeight ?? 0;
  return {
    top: `${Math.round(above) + 32}px`,
    right: `${side + 56}px`,
    bottom: `${below + 48}px`,
    left: "40px",
  } as const;
}

/**
 * Fit the graph to the canvas. On phones, keep labels legible (zoom ≥ 0.6, so a 17 px label
 * renders ≥ 10 px) and leave room for the sheet's peek; the user pans for the rest.
 */
export function useFit() {
  const { fitView } = useReactFlow();
  const { compact } = useCompactLayout();
  return useCallback(
    (duration = 250) =>
      fitView(
        compact
          ? {
              padding: {
                top: "36px",
                left: "16px",
                right: "16px",
                bottom: `${SHEET_PEEK_PX + 16}px`,
              },
              minZoom: 0.6,
              duration,
            }
          : { padding: desktopPadding(), duration },
      ),
    [fitView, compact],
  );
}
