"use client";

import { useReactFlow } from "@xyflow/react";
import type { Box } from "@archie/simulator/export";
import { NODE_HEIGHT, NODE_WIDTH } from "../board/layout";
import { useBoardStore } from "../store/board.store";
export type ExportKind = "json" | "mermaid" | "doc" | "svg" | "png" | "compose";

export const EXPORT_KINDS: ExportKind[] = ["json", "mermaid", "doc", "svg", "png", "compose"];

export const EXPORT_LABEL: Record<ExportKind, string> = {
  json: "JSON (re-importable)",
  mermaid: "Mermaid diagram",
  doc: "Design doc (Markdown)",
  svg: "Image (SVG)",
  png: "Image (PNG)",
  compose: "Docker Compose lab",
};

/** Runs an export with the canvas's current layout; the export code itself loads on first use. */
export function useExport() {
  const { getNodes } = useReactFlow();
  const notify = useBoardStore((s) => s.notify);
  return async (kind: ExportKind) => {
    const { board } = useBoardStore.getState();
    if (!board) return;
    const layout: Record<string, Box> = {};
    for (const n of getNodes()) {
      if (n.hidden) continue;
      layout[n.id] = { x: n.position.x, y: n.position.y, width: n.measured?.width ?? NODE_WIDTH, height: n.measured?.height ?? NODE_HEIGHT };
    }
    try {
      const { exportBoard } = await import("./exportBoard");
      await exportBoard(kind, board, layout);
    } catch (err) {
      console.error(err);
      const why = err instanceof Error && err.name === "LabError" ? err.message : "That export didn’t work in this browser. Try JSON.";
      notify(why, false);
    }
  };
}
