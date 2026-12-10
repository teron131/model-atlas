/** Pareto axis choices sit on the chart edges they control: the performance choice above the y-axis, and the resource choice beneath the x-axis; the find field ends the top edge. The plot names its own axes, so the rows carry no names, and every width lays them out alike. */

import type { ReactNode } from "react";

import styles from "../graphs.module.css";

export function ParetoFigureTop({
  yAxisControl,
  find,
}: {
  yAxisControl: ReactNode;
  find: ReactNode;
}) {
  return (
    <div className={styles.figureTop}>
      <div className={styles.axisControl}>
        {yAxisControl}
        {find}
      </div>
    </div>
  );
}

export function ParetoFigureFoot({ xAxisControl }: { xAxisControl: ReactNode }) {
  return (
    <div className={styles.figureFoot}>
      <div className={`${styles.axisControl} ${styles.axisControlX}`}>{xAxisControl}</div>
    </div>
  );
}
