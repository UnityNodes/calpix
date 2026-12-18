import type { SVGProps } from "react";

type GlyphProps = SVGProps<SVGSVGElement> & { size?: number };

function Frame({ size = 48, children, ...rest }: GlyphProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

const MARK_FINE = "M0 0h48v12h-48ZM0 12h12v24h-12ZM0 36h24v4h-24ZM28 36h4v4h-4ZM36 36h4v4h-4ZM0 40h28v4h-28ZM32 40h4v4h-4ZM40 40h4v4h-4ZM0 44h16v4h-16ZM20 44h4v4h-4ZM28 44h4v4h-4Z";
const MARK_BOLD = "M0 0h48v16h-48ZM0 16h16v16h-16ZM0 32h40v8h-40ZM0 40h32v8h-32Z";

export function Mark({ size = 48, ...rest }: GlyphProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true" {...rest}>
      <path d={size < 24 ? MARK_BOLD : MARK_FINE} />
    </svg>
  );
}

export function PactGlyph(props: GlyphProps) {
  return (
    <Frame {...props}>
      <path d="M8 10h32v28H8z" />
      <path d="M8 20h32" />
      <path d="M8 28h32" />
      <circle cx="24" cy="24" r="5" fill="currentColor" stroke="none" />
    </Frame>
  );
}

export function PledgeGlyph(props: GlyphProps) {
  return (
    <Frame {...props}>
      <path d="M8 18h32l-4 22H12z" />
      <path d="M16 18v-6h16v6" />
      <path d="M18 26h12M20 32h8" />
    </Frame>
  );
}

export function DrawGlyph(props: GlyphProps) {
  return (
    <Frame {...props}>
      <path d="M8 8h32v14H8z" />
      <path d="M24 16v24" />
      <path d="M16 32l8 8 8-8" />
    </Frame>
  );
}

export function CallGlyph(props: GlyphProps) {
  return (
    <Frame {...props}>
      <path d="M10 40V24a14 14 0 0 1 28 0c0 6-4 10-10 10s-8-3-8-7 3-6 6-6 4 2 4 4" />
    </Frame>
  );
}

export function CureGlyph(props: GlyphProps) {
  return (
    <Frame {...props}>
      <path d="M12 6h24M12 42h24" />
      <path d="M14 6c0 10 10 12 10 18S14 32 14 42M34 6c0 10-10 12-10 18s10 8 10 18" />
      <path d="M19 38h10" />
    </Frame>
  );
}

export function SeizeGlyph(props: GlyphProps) {
  return (
    <Frame {...props}>
      <path d="M6 14h22v26H6z" />
      <path d="M34 14h8v26h-8" />
      <path d="M31 6v40" strokeDasharray="4 4" />
    </Frame>
  );
}

export function CloseGlyph(props: GlyphProps) {
  return (
    <Frame {...props}>
      <path d="M8 8h32v32H8z" />
      <path d="M16 24l6 6 10-12" />
    </Frame>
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
