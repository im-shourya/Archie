import { applyBatch, buildTemplate, simulate, type Graph } from "@archie/simulator";
import type { ReactNode } from "react";
import styles from "./steps.module.css";

/** The drawings quote the real simulator on the three-tier template, before and after losing Redis. */
const board = buildTemplate("three-tier");
const killed = applyBatch(board, [{ type: "fail", id: "redis" }]);
if (!killed.ok) throw new Error("the three-tier template has no redis to fail");

const loads = (graph: Graph) => {
  const { nodes } = simulate(graph);
  return (id: string) => nodes[id]!.rho;
};
const loaded = loads(board);
const broken = loads(killed.graph);
const percent = (rho: number) => `${Math.round(rho * 100)}%`;

const STEPS = [
  {
    title: "Say it",
    utterance: "“Five replicas of the API.”",
    body: "Short commands apply locally in well under a millisecond. Anything unclear is never guessed.",
    paper: styles.peri,
    drawing: <SayIt />,
  },
  {
    title: "Load it",
    utterance: "“Send fifty thousand requests a second.”",
    body: "Every component shows its load and utilization, and the bottleneck explains itself with the numbers.",
    paper: styles.butter,
    drawing: <LoadIt />,
  },
  {
    title: "Break it",
    utterance: "“Kill Redis.”",
    body: "Reads flood the database, replicas saturate, and the blast radius shows exactly what changed.",
    paper: styles.graph,
    drawing: <BreakIt />,
  },
];

export function StepsSection() {
  return (
    <section aria-labelledby="how-heading" className={styles.section}>
      <h2 id="how-heading" className={styles.heading}>
        Say&nbsp;it. Load&nbsp;it. <em>Break</em>&nbsp;it.
      </h2>
      <p className={styles.lede}>Three sentences, out loud, from an empty board to a failure you can explain.</p>
      <svg aria-hidden="true" width="0" height="0" className={styles.defs}>
        <symbol id="steps-slip" viewBox="0 0 132 92">
          <image className={styles.day} href="/home/steps/slip-light.webp" width="132" height="92" />
          <image className={styles.night} href="/home/steps/slip-dark.webp" width="132" height="92" />
        </symbol>
      </svg>
      <ol className={styles.pile}>
        {STEPS.map((step) => (
          <li key={step.title} className={`${styles.sheet} ${step.paper}`}>
            <div className={styles.tilt}>
              <div className={styles.copy}>
                <h3 className={styles.title}>{step.title}</h3>
                <p className={styles.utterance}>{step.utterance}</p>
                <p className={styles.body}>{step.body}</p>
              </div>
              <svg aria-hidden="true" viewBox="0 0 480 400" className={styles.drawing}>
                {step.drawing}
              </svg>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Slip({ x, y, turn = 0, size = 1, children }: { x: number; y: number; turn?: number; size?: number; children: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`} className={styles.slip}>
      <use href="#steps-slip" x="-66" y="-46" width="132" height="92" />
      {children}
    </g>
  );
}

function Part({ name, rho, bar, ...at }: { x: number; y: number; turn?: number; name: string; rho: number; bar?: boolean }) {
  const over = rho > 1 ? styles.over : undefined;
  return (
    <Slip size={1.12} {...at}>
      <text y={bar ? -12 : -6}>{name}</text>
      <text y={bar ? 9 : 17} className={`${styles.figure} ${over ?? ""}`}>
        {percent(rho)}
      </text>
      {bar && (
        <>
          <path d="M-46 23h92" className={styles.track} />
          <path d={`M-46 23q${46 * rho}-2 ${92 * rho} 0`} pathLength={1} className={`${styles.marker} ${styles.draw} ${over ?? ""}`} />
        </>
      )}
    </Slip>
  );
}

/** Requests as pen strands: more strands, more requests. */
function Flow({ from: [x1, y1], to: [x2, y2], bend: [cx, cy], strands }: Record<"from" | "to" | "bend", [number, number]> & { strands: number }) {
  return Array.from({ length: strands }, (_, i) => {
    const o = (i - (strands - 1) / 2) * 6;
    // Spread the strands across the direction of travel.
    const [dx, dy] = Math.abs(x2 - x1) > Math.abs(y2 - y1) ? [0, o] : [o, 0];
    return (
      <path
        key={i}
        d={`M${x1 + dx} ${y1 + dy}Q${cx + dx * 1.9} ${cy + dy * 1.9} ${x2 + dx} ${y2 + dy}`}
        pathLength={1}
        className={`${styles.pen} ${styles.draw}`}
      />
    );
  });
}

/** A voice trace: the seven syllables of the command, loudness by hand, running out into a straight line. */
const SYLLABLES = [0.7, 0.28, 0.62, 0.36, 0.2, 0.9, 0.74];
const VOICE = Array.from({ length: 260 }, (_, i) => {
  const at = (i / 259) * SYLLABLES.length;
  const loud = (SYLLABLES[Math.floor(at)] ?? 0) * Math.sin(Math.PI * (at % 1)) ** 0.8;
  const y = 84 + 46 * loud * (0.72 * Math.sin(i * 1.02) + 0.28 * Math.sin(i * 1.73 + 1));
  return `${i ? "L" : "M"}${(6 + i * 0.96).toFixed(1)} ${y.toFixed(1)}`;
}).join("");

function SayIt() {
  return (
    <>
      <path d={VOICE} pathLength={1} className={`${styles.pen} ${styles.draw}`} />
      <path d="M256 84c18 1 34 2 52 0" pathLength={1} className={`${styles.pen} ${styles.draw}`} />
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          d={`M${352 + i * 9} 122C${344 + i * 10} 200 ${56 + i * 94} 180 ${54 + i * 93} ${262 + (i % 2) * 10}`}
          pathLength={1}
          className={`${styles.pen} ${styles.draw}`}
        />
      ))}
      <Slip x={370} y={84} turn={-3} size={1.1}>
        <text y="-4">API</text>
        <text y="18" className={styles.figure}>
          ×5
        </text>
      </Slip>
      {[-4, 3, -2, 4, -3].map((turn, i) => (
        <Slip key={i} x={54 + i * 93} y={296 + (i % 2) * 10} turn={turn} size={0.78}>
          <text y="6">API {i + 1}</text>
        </Slip>
      ))}
    </>
  );
}

function LoadIt() {
  return (
    <>
      <Flow from={[66, 76]} to={[160, 70]} bend={[110, 58]} strands={5} />
      <Flow from={[262, 70]} to={[350, 96]} bend={[306, 62]} strands={5} />
      <Flow from={[372, 134]} to={[130, 258]} bend={[330, 196]} strands={5} />
      <Flow from={[404, 134]} to={[360, 300]} bend={[424, 206]} strands={1} />
      <text x="4" y="81">
        Users
      </text>
      <Part x={206} y={70} turn={-2} name="Balancer" rho={loaded("lb")} bar />
      <Part x={392} y={98} turn={2} name="API" rho={loaded("api")} bar />
      <Part x={104} y={272} turn={2} name="Redis" rho={loaded("redis")} bar />
      <Part x={344} y={312} turn={-2} name="Postgres" rho={loaded("pg")} bar />
    </>
  );
}

function BreakIt() {
  return (
    <>
      <path d="M150 66c50-14 96-16 150-8" className={`${styles.pen} ${styles.gone}`} />
      <Flow from={[72, 108]} to={[70, 310]} bend={[40, 200]} strands={2} />
      <Flow from={[96, 108]} to={[236, 250]} bend={[116, 206]} strands={3} />
      <Flow from={[128, 100]} to={[408, 310]} bend={[330, 130]} strands={2} />
      <Slip x={92} y={72} turn={-3}>
        <text y="6">API</text>
      </Slip>
      <g className={styles.dead}>
        <Slip x={366} y={62} turn={7}>
          <text y="6">Redis</text>
        </Slip>
      </g>
      <path d="M318 30c30 18 62 40 98 66" pathLength={1} className={`${styles.pen} ${styles.red} ${styles.draw}`} />
      <path d="M412 24c-28 24-58 48-90 76" pathLength={1} className={`${styles.pen} ${styles.red} ${styles.draw}`} />
      <Part x={70} y={330} turn={3} name="Replica 1" rho={broken("pg-r1")} />
      <Part x={410} y={326} turn={-3} name="Replica 2" rho={broken("pg-r2")} />
      <Part x={240} y={254} turn={-1} name="Postgres" rho={broken("pg")} />
      <path
        d="M292 194c-52-20-130-10-142 44-12 56 50 82 108 76 58-6 92-40 80-80-12-38-80-56-140-36-36 12-58 36-52 66"
        pathLength={1}
        className={`${styles.pen} ${styles.red} ${styles.draw}`}
      />
    </>
  );
}
