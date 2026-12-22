import type { NodeKind } from "./types";

/** Component families (docs/06 · Node cards and logos): the family picks the card's paper colour. */
export type Family = "users" | "edge" | "compute" | "data" | "async" | "outside";

export const FAMILY: Record<NodeKind, Family> = {
  client: "users",
  cdn: "edge",
  lb: "edge",
  gateway: "edge",
  service: "compute",
  worker: "compute",
  cache: "data",
  sql: "data",
  nosql: "data",
  search: "data",
  objectstore: "data",
  queue: "async",
  external: "outside",
};

/** Corner radius of the folder every component is drawn as. */
export const FOLDER_RADIUS = 14;

/** The folder's front flap: a tab on the left that curves down to a lower edge on the right. */
export function folderFlap(w: number, h: number): string {
  const r = FOLDER_RADIUS;
  return (
    `M0 21Q0 11 10 11H${w - 60}C${w - 48} 11 ${w - 48} 36 ${w - 34} 36H${w - 12}Q${w} 36 ${w} 48` +
    `V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}Z`
  );
}
