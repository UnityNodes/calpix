import type { SVGProps } from "react";

type GlyphProps = SVGProps<SVGSVGElement> & { size?: number };

const MARK_FINE = "M0 0h48v12h-48ZM0 12h12v24h-12ZM0 36h24v4h-24ZM28 36h4v4h-4ZM36 36h4v4h-4ZM0 40h28v4h-28ZM32 40h4v4h-4ZM40 40h4v4h-4ZM0 44h16v4h-16ZM20 44h4v4h-4ZM28 44h4v4h-4Z";
const MARK_BOLD = "M0 0h48v16h-48ZM0 16h16v16h-16ZM0 32h40v8h-40ZM0 40h32v8h-32Z";

export function Mark({ size = 48, ...rest }: GlyphProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true" {...rest}>
      <path d={size < 24 ? MARK_BOLD : MARK_FINE} />
    </svg>
  );
}

export function Numeral({ n, className }: { n: number; className?: string }) {
  const bars = Math.floor(n / 5);
  const dots = n % 5;
  const w = 40;
  const dotR = 3.2;
  const gap = 10;
  const dotsWidth = dots > 0 ? (dots - 1) * gap : 0;
  const height = (dots > 0 ? 10 : 0) + bars * 8 + 2;
  return (
    <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} className={className} aria-label={String(n)} role="img">
      {Array.from({ length: dots }, (_, i) => (
        <circle key={`d${i}`} cx={w / 2 - dotsWidth / 2 + i * gap} cy={4} r={dotR} fill="currentColor" />
      ))}
      {Array.from({ length: bars }, (_, i) => (
        <rect key={`b${i}`} x={2} y={(dots > 0 ? 10 : 0) + i * 8} width={w - 4} height={4.5} fill="currentColor" />
      ))}
    </svg>
  );
}
