import { linePoints, type CumulativePoint } from "@/features/analytics/analytics";

interface Props {
  points: CumulativePoint[];
  target: number | null;
  /** Describes the period, e.g. "December 2026". Used in the accessible name. */
  period: string;
}

const WIDTH = 600;
const HEIGHT = 180;

/** Inline SVG line chart of running completions. Has an aria-label and a table alternative. */
export function CumulativeChart({ points, target, period }: Props) {
  const total = points.length > 0 ? points[points.length - 1].cumulative : 0;
  const peak = points.reduce((max, p) => Math.max(max, p.cumulative), 0);
  const maxValue = Math.max(1, peak, target ?? 0);
  const line = linePoints(
    points.map((p) => p.cumulative),
    WIDTH,
    HEIGHT,
    maxValue,
  );
  const targetY = target !== null ? HEIGHT - (Math.min(target, maxValue) / maxValue) * HEIGHT : null;
  const label = `Cumulative completed tasks for ${period}: ${total} so far${target !== null ? `, monthly target ${target}` : ""}.`;

  return (
    <figure className="space-y-2">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={label}
        className="h-44 w-full overflow-visible text-accent"
        preserveAspectRatio="none"
      >
        <line x1="0" y1={HEIGHT} x2={WIDTH} y2={HEIGHT} stroke="currentColor" strokeOpacity="0.25" />
        {targetY !== null && (
          <line x1="0" y1={targetY} x2={WIDTH} y2={targetY} stroke="currentColor" strokeOpacity="0.6" strokeDasharray="6 6" />
        )}
        {line && <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      </svg>
      <figcaption className="flex justify-between text-xs text-muted">
        <span>{points[0]?.date ?? ""}</span>
        <span>
          {total} done{target !== null ? ` of ${target} target` : ""}
        </span>
        <span>{points[points.length - 1]?.date ?? ""}</span>
      </figcaption>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Completed that day</th>
            <th scope="col">Running total</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.date}>
              <td>{p.date}</td>
              <td>{p.count}</td>
              <td>{p.cumulative}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
