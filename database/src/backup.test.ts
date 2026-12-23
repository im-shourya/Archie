import { describe, expect, it } from "vitest";
import { buildTemplate } from "@archie/simulator";
import { decodeBackup, encodeBackup, MAX_BACKUP_BYTES } from "./file";

const graph = buildTemplate("three-tier");

describe("backup file", () => {
  it("round trips every board", () => {
    const boards = [
      { name: "One", graph },
      { name: "Two", graph: buildTemplate("chat") },
    ];
    expect(decodeBackup(encodeBackup(boards))).toEqual({ ok: true, value: { boards, skipped: 0 } });
  });

  it("is not claimed for other files", () => {
    expect(decodeBackup("not json")).toBeNull();
    expect(decodeBackup('{"format":"archie-board"}')).toBeNull();
  });

  it("keeps the good boards when one is invalid", () => {
    const file = JSON.parse(encodeBackup([{ name: "Good", graph }]));
    file.boards.push({ name: "Bad", graph: { nodes: "no" } });
    expect(decodeBackup(JSON.stringify(file))).toMatchObject({ ok: true, value: { boards: [{ name: "Good" }], skipped: 1 } });
  });

  it("refuses a newer version and an oversized file", () => {
    expect(decodeBackup('{"format":"archie-backup","version":2,"boards":[]}')).toMatchObject({ ok: false });
    expect(decodeBackup(" ".repeat(MAX_BACKUP_BYTES + 1))).toMatchObject({ ok: false, error: expect.stringContaining("20 MB") });
  });
});
