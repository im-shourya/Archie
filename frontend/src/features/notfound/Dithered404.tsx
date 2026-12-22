"use client";

import { useEffect, useRef } from "react";
import { onThemeChange } from "@/lib/theme";
import styles from "./notfound.module.css";

const FPS = 12;
// Ordered dither, so the ribbon edges break up like a print screen instead of banding.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// Stray marks as fractions of the panel, kept to the corners the ribbons leave empty: [x, y, cells wide].
const STRAYS = [
  [0.05, 0.22, 1], [0.11, 0.1, 3], [0.19, 0.3, 1], [0.27, 0.07, 1], [0.07, 0.46, 2],
  [0.94, 0.76, 1], [0.86, 0.9, 3], [0.77, 0.68, 1], [0.69, 0.93, 1], [0.93, 0.52, 2],
] as const;

/** The mark for one brightness level (1 diamond, 2 cross, 3 square), drawn once and stamped per cell. */
function glyph(level: number, size: number, colour: string): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = size;
  const c = sprite.getContext("2d")!;
  const pad = size * 0.14;
  const end = size - pad;
  const mid = size / 2;
  c.fillStyle = c.strokeStyle = colour;
  if (level === 3) {
    c.fillRect(pad, pad, end - pad, end - pad);
  } else if (level === 2) {
    c.lineWidth = size * 0.2;
    c.beginPath();
    c.moveTo(pad, pad);
    c.lineTo(end, end);
    c.moveTo(end, pad);
    c.lineTo(pad, end);
    c.stroke();
  } else {
    const r = size * 0.28;
    c.beginPath();
    c.moveTo(mid, mid - r);
    c.lineTo(mid + r, mid);
    c.lineTo(mid, mid + r);
    c.lineTo(mid - r, mid);
    c.fill();
  }
  return sprite;
}

/** The "404" as one byte per grid cell: 2 is a digit, 1 the clear margin round it, 0 open field. */
function digitMask(cols: number, rows: number, top: number, font: string): Uint8Array {
  const off = document.createElement("canvas");
  off.width = cols;
  off.height = rows;
  const c = off.getContext("2d", { willReadFrequently: true })!;
  c.font = `900 100px ${font}`;
  const size = Math.min((rows - top) * 0.82, (100 * cols * 0.86) / c.measureText("404").width);
  c.font = `900 ${size}px ${font}`;
  c.textAlign = "center";
  const box = c.measureText("404");
  c.fillText("404", cols / 2, (top + rows + box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
  const alpha = c.getImageData(0, 0, cols, rows).data;
  const mask = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (alpha[(y * cols + x) * 4 + 3]! < 128) continue;
      for (let j = Math.max(0, y - 1); j <= Math.min(rows - 1, y + 1); j++) {
        for (let i = Math.max(0, x - 1); i <= Math.min(cols - 1, x + 1); i++) mask[j * cols + i] ||= 1;
      }
      mask[y * cols + x] = 2;
    }
  }
  return mask;
}

/** A printed sheet of drifting dithered ribbons with "404" in it. Decorative: the page's h1 says it. */
export function Dithered404({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const font = getComputedStyle(document.documentElement).getPropertyValue("--font-schibsted") || "sans-serif";
    let cell = 8;
    let cols = 0;
    let rows = 0;
    let mask: Uint8Array = new Uint8Array();
    let marks: HTMLCanvasElement[][] = [];
    let digit = "";
    let time = 0;
    let timer: number | undefined;
    let visible = false;
    let ready = false;

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const ox = Math.floor((canvas.width - cols * cell) / 2);
      const oy = Math.floor((canvas.height - rows * cell) / 2);

      ctx.fillStyle = digit;
      for (let i = 0; i < mask.length; i++) {
        if (mask[i] === 2) ctx.fillRect(ox + (i % cols) * cell, oy + Math.floor(i / cols) * cell, cell, cell);
      }

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const inside = mask[y * cols + x]!;
          if (inside === 1) continue;
          const u = x / cols;
          const v = y / rows;
          // Signed distance from the bottom-left to top-right diagonal; the envelope empties the other two corners.
          const d = u + v - 1;
          const along = u - v;
          const wave = Math.sin(d * 13 + Math.sin(along * 3.2 + time * 0.35) * 1.3 - time * 0.55);
          const light =
            Math.exp(-((d / 0.55) ** 4)) * (0.5 + 0.5 * wave) + (BAYER[(y % 4) * 4 + (x % 4)]! / 16 - 0.5) * 0.3;
          // A higher bar inside the digits keeps their shape readable.
          const level = light > (inside ? 0.9 : 0.77) ? 3 : light > (inside ? 0.68 : 0.54) ? 2 : light > (inside ? 0.46 : 0.32) ? 1 : 0;
          if (level) ctx.drawImage(marks[inside ? 1 : 0]![level - 1]!, ox + x * cell, oy + y * cell);
        }
      }

      for (const [u, v, wide] of STRAYS) {
        const x = Math.round(u * cols);
        const y = Math.round(v * rows);
        for (let i = 0; i < wide; i++) ctx.drawImage(marks[0]![2]!, ox + (x + i) * cell, oy + y * cell);
      }
    };

    const paint = () => {
      const css = getComputedStyle(canvas);
      const colour = (name: string) => css.getPropertyValue(name).trim();
      digit = colour("--collage-digit");
      marks = [colour("--collage-glyph"), colour("--collage-ink")].map((c) => [1, 2, 3].map((level) => glyph(level, cell, c)));
      if (ready) draw();
    };

    const build = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      // Whole device pixels per cell keeps the grid crisp.
      cell = Math.max(4, Math.round(Math.min(8, Math.max(4, width / 180)) * ratio));
      cols = Math.ceil(canvas.width / cell);
      rows = Math.ceil(canvas.height / cell);
      if (!cols || !rows) return;
      // Rows the floating header covers, so the digits sit clear of it.
      const top = ((parseFloat(getComputedStyle(canvas).getPropertyValue("--clear-top")) || 0) * ratio) / cell;
      mask = digitMask(cols, rows, top, font);
      paint();
    };

    const sync = () => {
      window.clearInterval(timer);
      timer = undefined;
      if (!ready) return;
      if (still.matches) {
        time = 0;
        draw();
      } else if (visible && !document.hidden) {
        timer = window.setInterval(() => {
          time += 1 / FPS;
          draw();
        }, 1000 / FPS);
      }
    };

    const resize = new ResizeObserver(() => ready && build());
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry!.isIntersecting;
      sync();
    });
    const offTheme = onThemeChange(paint);
    document.addEventListener("visibilitychange", sync);
    still.addEventListener("change", sync);

    let gone = false;
    const start = () => {
      if (gone) return;
      ready = true;
      build();
      resize.observe(canvas);
      seen.observe(canvas);
      sync();
    };
    // A failed font load still draws, in the fallback face.
    document.fonts.load(`900 100px ${font}`, "404").then(start, start);

    return () => {
      gone = true;
      window.clearInterval(timer);
      resize.disconnect();
      seen.disconnect();
      offTheme();
      document.removeEventListener("visibilitychange", sync);
      still.removeEventListener("change", sync);
    };
  }, []);

  return (
    <div className={`${styles.sheet} ${className}`} aria-hidden="true">
      <canvas ref={ref} className={styles.canvas} />
    </div>
  );
}
