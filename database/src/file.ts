import * as z from "zod/mini";
import { GraphSchema, type Graph } from "@archie/simulator";
import { BOARD_SCHEMA_VERSION } from "./schema";
import type { ShareResult } from "./share";

/** Export → JSON and Open file (FR-043, docs/28 · backups). Same validation as share links. */
export const BOARD_FILE_FORMAT = "archie-board";
export const MAX_BOARD_FILE_BYTES = 1024 * 1024;

const BoardFileSchema = z.object({
  format: z.literal(BOARD_FILE_FORMAT),
  version: z.number().check(z.int(), z.positive()),
  name: z.string().check(z.minLength(1), z.maxLength(80)),
  graph: GraphSchema,
});

export function encodeBoardFile(board: { name: string; graph: Graph }, exportedAt: Date = new Date()): string {
  const file = {
    format: BOARD_FILE_FORMAT,
    version: BOARD_SCHEMA_VERSION,
    name: board.name.slice(0, 80) || "Untitled board",
    exportedAt: exportedAt.toISOString(),
    graph: board.graph,
  };
  return JSON.stringify(file, null, 2) + "\n";
}

/** Errors never echo the file's contents back. */
export function decodeBoardFile(text: string): ShareResult<{ name: string; graph: Graph }> {
  if (new TextEncoder().encode(text).length > MAX_BOARD_FILE_BYTES) return { ok: false, error: "That file is larger than 1 MB." };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file isn't JSON." };
  }
  const head = json as { format?: unknown; version?: unknown } | null;
  if (head?.format !== BOARD_FILE_FORMAT) return { ok: false, error: "That file isn't an Archie board export." };
  if (typeof head.version === "number" && head.version > BOARD_SCHEMA_VERSION) {
    return { ok: false, error: "That board was made with a newer version of Archie." };
  }
  const parsed = BoardFileSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: "That board file is damaged or has values out of range." };
  return { ok: true, value: { name: parsed.data.name, graph: parsed.data.graph } };
}

/** "Download all boards": the designs only, not chat or history. */
export const BACKUP_FORMAT = "archie-backup";
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
const BACKUP_VERSION = 1;

const BackupBoardSchema = z.object({ name: z.string().check(z.minLength(1), z.maxLength(80)), graph: GraphSchema });
export type BackupBoard = z.infer<typeof BackupBoardSchema>;

export function encodeBackup(boards: readonly { name: string; graph: Graph }[]): string {
  return JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    boards: boards.map((b) => ({ name: b.name.slice(0, 80) || "Untitled board", graph: b.graph })),
  });
}

/** Null when the text is not a backup at all, so the caller can try it as a single board file. */
export function decodeBackup(text: string): ShareResult<{ boards: BackupBoard[]; skipped: number }> | null {
  if (new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) return { ok: false, error: "That file is larger than 20 MB." };
  let json: { format?: unknown; version?: unknown; boards?: unknown } | null;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  if (json?.format !== BACKUP_FORMAT) return null;
  if (typeof json.version === "number" && json.version > BACKUP_VERSION) {
    return { ok: false, error: "That backup was made with a newer version of Archie." };
  }
  if (json.version !== BACKUP_VERSION || !Array.isArray(json.boards)) return { ok: false, error: "That backup file is damaged." };
  // One damaged board must not cost the others.
  const boards = json.boards.flatMap((raw) => {
    const parsed = BackupBoardSchema.safeParse(raw);
    return parsed.success ? [parsed.data] : [];
  });
  return { ok: true, value: { boards, skipped: json.boards.length - boards.length } };
}
