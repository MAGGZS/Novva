interface SparklineProps {
  values: number[];
  stroke: string;
  height?: number;
}

export function Sparkline({ values, stroke, height = 44 }: SparklineProps) {
  const safe = values.length > 1 ? values : [0, 0];
  const width = 200;
  const maxY = height - 4;

  const points = safe
    .map((val, idx) => {
      const clamped = Math.max(0, Math.min(100, val));
      const x = (idx / (safe.length - 1)) * width;
      const y = maxY - (clamped / 100) * (maxY - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="block w-full"
      style={{ height }}
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        points={points}
      />
    </svg>
  );
}
