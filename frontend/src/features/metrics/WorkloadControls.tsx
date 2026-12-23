"use client";

import { useState } from "react";
import { MAX_RPS, type Workload } from "@archie/simulator";
import { compact } from "@/lib/format";
import styles from "./metrics.module.css";

export type WorkloadPatch = Partial<Workload>;

const STEPS = 1000;
/** Log scale, so 100 rps and 1M rps are both reachable by hand. Two significant figures. */
const toRps = (at: number) => Number((10 ** ((at / STEPS) * Math.log10(MAX_RPS))).toPrecision(2));
const toStep = (rps: number) => Math.round((Math.log10(Math.max(1, rps)) / Math.log10(MAX_RPS)) * STEPS);

/**
 * Traffic sliders. The draft stays local while dragging and commits once on release, so one drag
 * is one undo step and one history entry.
 */
export function WorkloadControls({ workload, onWorkload }: { workload: Workload; onWorkload(patch: WorkloadPatch): void }) {
  const [draft, setDraft] = useState<WorkloadPatch>({});
  const [exact, setExact] = useState<string | null>(null);
  const value = { ...workload, ...draft };

  function commit(patch: WorkloadPatch = draft) {
    const changed = Object.entries(patch).some(([k, v]) => workload[k as keyof Workload] !== v);
    if (changed) onWorkload(patch);
    setDraft({});
  }

  function commitExact() {
    const rps = Number(exact);
    if (exact !== null && exact.trim() !== "" && rps >= 0 && rps <= MAX_RPS) commit({ rps });
    setExact(null);
  }

  const slider = (name: string, at: number, min: number, max: number, text: string, read: (n: number) => WorkloadPatch) => (
    <label className={styles.slider}>
      <span>
        {name} <b>{text}</b>
      </span>
      <input
        type="range"
        aria-label={name}
        aria-valuetext={text}
        min={min}
        max={max}
        value={at}
        onChange={(e) => setDraft(read(Number(e.target.value)))}
        onPointerUp={() => commit()}
        onKeyUp={() => commit()}
        onBlur={() => commit()}
      />
    </label>
  );

  return (
    <div className={styles.controls}>
      {slider("Requests per second", toStep(value.rps), 0, STEPS, `${compact(value.rps)} rps`, (n) => ({ rps: toRps(n) }))}
      {slider("Reads", Math.round(value.readRatio * 100), 0, 100, `${Math.round(value.readRatio * 100)}%`, (n) => ({
        readRatio: n / 100,
      }))}
      {slider("Peak multiplier", value.peakMultiplier, 1, 100, `×${value.peakMultiplier}`, (n) => ({ peakMultiplier: n }))}
      <label className={styles.exact}>
        <span>Exact rps</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_RPS}
          value={exact ?? String(value.rps)}
          onChange={(e) => setExact(e.target.value)}
          onBlur={commitExact}
          onKeyDown={(e) => e.key === "Enter" && commitExact()}
        />
      </label>
    </div>
  );
}
