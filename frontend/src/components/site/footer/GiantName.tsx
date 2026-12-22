import styles from "./footer.module.css";

/*
 * The name as paper letters on a torn strip. The I is squashed under a pile of sheets, and a small
 * server on the E has just circled it. Drawn in a 1360 x 470 box; the letters stand on y = 420.
 */
export function GiantName() {
  return (
    <div className={styles.scene} aria-hidden="true">
      <div className={styles.strip} />
      <div className={styles.word}>
        <svg viewBox="0 0 1360 470" className={styles.pen} focusable="false">
          <path
            className={styles.ground}
            d="M-14 424C90 420 170 425 290 422S520 426 640 422S880 420 985 424S1190 421 1374 423M40 434c16-2 30 1 44-1M560 436c22-1 40 2 66 0M892 435c10-1 16 1 25 0M1290 435c18-2 32 1 47-1"
          />
          <path
            className={styles.loop}
            pathLength={1}
            d="M1128 112C1088 92 1040 104 1022 170C1002 246 1000 350 1026 410C1046 452 1118 458 1146 416C1174 366 1176 236 1158 164C1148 126 1122 104 1086 102C1072 102 1060 106 1050 113"
          />
          <text className={styles.note} x="1020" y="92" textAnchor="end">
            found it.
          </text>
          <g className={styles.helper}>
            <g transform="translate(1284 131)">
              {/* legs, then the box, then the arms and marker over it */}
              <path d="M-13-2C-15 16-10 30-13 47M11-2C15 14 21 26 17 43" />
              <path className={styles.shoe} d="M-10 46c-3-3-17 1-18 7 5 2 14 2 19 0zM20 42c-3-3-16 2-17 8 5 2 14 1 19-1z" />
              <g transform="rotate(-5)">
                <path d="M9-78C7-88 15-90 12-100" />
                <circle className={styles.lamp} cx="12" cy="-104" r="4.5" />
                <path
                  className={styles.body}
                  d="M-30-77C-10-80 14-80 31-76C34-53 34-24 32-2C10 1-14 1-32-2C-35-26-34-54-30-77Z"
                />
                <path d="M-33-30C-12-28 12-28 33-30M-22-15C-14-16-6-14 2-15M-22-9C-16-10-12-8-6-9" />
                <circle className={styles.lamp} cx="19" cy="-13" r="3.5" />
                <circle className={styles.eye} cx="-17" cy="-55" r="3.2" />
                <circle className={styles.eye} cx="4" cy="-56" r="3.2" />
                <path d="M-12-45C-9-41-3-41 0-46" />
              </g>
              <path d="M34-40C48-34 50-14 43 0M-35-36C-48-26-62-26-76-37" />
              <path className={styles.marker} d="M-60-58L-52-50L-90-15L-98-23Z" />
              <path className={styles.nib} d="M-98-23L-90-15L-104-10Z" />
              <path className={styles.hand} d="M-82-40C-80-47-70-46-68-39C-67-32-78-30-82-40Z" />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
