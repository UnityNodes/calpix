import type { Status } from "@/lib/chain";

const TILT: Record<Status, number> = {
  None: 0,
  Open: 9,
  Active: 7,
  MarginCall: -4,
  Liquidatable: -9,
  Liquidated: 0,
  Closed: 0,
};

export function tiltFor(status: Status, ratio?: number | null, callBps?: number | null) {
  if (ratio != null && callBps && status !== "Liquidated" && status !== "Closed") {
    const t = ((ratio * 1e4 - callBps) / 5500) * 11;
    return Math.max(-11, Math.min(11, t));
  }
  return TILT[status];
}

export function Scale({ status, tilt, className }: { status: Status; tilt: number; className?: string }) {
  const empty = status === "Liquidated" || status === "Closed";
  const hasDebt = status === "Active" || status === "MarginCall" || status === "Liquidatable";
  const alarm = status === "MarginCall" || status === "Liquidatable" || status === "Liquidated";
  const rad = (tilt * Math.PI) / 180;
  const arm = 118;
  const ly = Math.sin(rad) * arm;
  const lx = Math.cos(rad) * arm;
  return (
    <svg viewBox="0 0 360 260" className={className} role="img" aria-label={`Scale: ${status}`}>
      <defs>
        <radialGradient id="lamp" cx="50%" cy="8%" r="52%">
          <stop offset="0%" stopColor={alarm ? "#e95678" : "#fab795"} stopOpacity="0.28" />
          <stop offset="100%" stopColor="#1c1e26" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="brass" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#f0c79c" />
          <stop offset="100%" stopColor="#a87650" />
        </linearGradient>
      </defs>
      <rect width="360" height="260" fill="url(#lamp)" />
      <path d="M120 248h120v-14h-16v-14h-16v-14h-56v14h-16v14h-16z" fill="#2e303e" />
      <rect x="177" y="70" width="6" height="138" fill="url(#brass)" />
      <path d="M180 52l9 18h-18z" fill="url(#brass)" />
      <g style={{ transition: "transform 1.1s cubic-bezier(.3,1.4,.5,1)", transformOrigin: "180px 78px", transform: `rotate(${-tilt}deg)` }}>
        <rect x={180 - arm - 6} y="75" width={arm * 2 + 12} height="6" rx="1" fill="url(#brass)" />
        <circle cx="180" cy="78" r="8" fill="#8c6644" />
      </g>
      {[-1, 1].map((side) => {
        const x = 180 + side * arm;
        const y = 78;
        const panY = y + 70;
        const dx = side * (lx - arm);
        const dy = side * -ly;
        return (
          <g key={side} style={{ transition: "transform 1.1s cubic-bezier(.3,1.4,.5,1)", transform: `translate(${dx}px, ${dy}px)` }}>
            <path d={`M${x} ${y}L${x - 42} ${panY}M${x} ${y}L${x + 42} ${panY}`} stroke="#a87650" strokeWidth="1.5" />
            <path d={`M${x - 50} ${panY}h100l-10 10h-80z`} fill="url(#brass)" />
            {side === -1 && !empty && status !== "None" && (
              <g>
                <rect x={x - 26} y={panY - 40} width="52" height="40" fill="#0d0e13" stroke="#2e303e" />
                <rect x={x - 26} y={panY - 30} width="52" height="4" fill="#c99a6c" />
                <circle cx={x} cy={panY - 18} r="9" fill="#e08866" />
                <path d={`M${x - 4} ${panY - 14}v-8h8v6h-4v-2`} stroke="#7a2f2a" strokeWidth="1.6" fill="none" />
              </g>
            )}
            {side === 1 && hasDebt && (
              <g>
                {[0, 1, 2, 3, 4].map((k) => (
                  <ellipse key={k} cx={x - 10} cy={panY - 4 - k * 6} rx="15" ry="4.5" fill="#25b0bc" stroke="#147f88" />
                ))}
                {[0, 1, 2].map((k) => (
                  <ellipse key={`b${k}`} cx={x + 16} cy={panY - 4 - k * 6} rx="15" ry="4.5" fill="#25b0bc" stroke="#147f88" />
                ))}
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
