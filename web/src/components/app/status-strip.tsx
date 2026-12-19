import type { Status } from "@/lib/chain";

const PATH: Status[] = ["Open", "Active", "MarginCall", "Liquidatable"];
const LABEL: Record<Status, string> = {
  None: "None",
  Open: "Open",
  Active: "Active",
  MarginCall: "Margin call",
  Liquidatable: "Liquidatable",
  Liquidated: "Liquidated",
  Closed: "Closed",
};

export function statusLabel(s: Status) {
  return LABEL[s];
}

export function statusTone(s: Status) {
  if (s === "MarginCall" || s === "Liquidatable" || s === "Liquidated") return "text-coral";
  if (s === "Active") return "text-tide";
  if (s === "Closed") return "text-dim";
  return "text-peach";
}

export function StatusStrip({ status }: { status: Status }) {
  const end = status === "Liquidated" || status === "Closed" ? status : null;
  const at = PATH.indexOf(status);
  return (
    <ol className="grid grid-cols-5 border border-crease bg-deep/90 font-mono text-[10px] tracking-[0.04em] uppercase sm:text-[11px] sm:tracking-[0.12em]">
      {[...PATH, end ?? "Closed"].map((s, i) => {
        const current = s === status;
        const past = end
          ? s === "Open" || s === "Active" || (status === "Liquidated" && (s === "MarginCall" || s === "Liquidatable"))
          : i < at;
        return (
          <li
            key={s}
            className={`min-w-0 border-r border-crease px-1.5 py-3 [overflow-wrap:anywhere] hyphens-auto last:border-r-0 sm:px-2 ${current ? `${statusTone(s)} font-semibold` : past ? "text-paper/60" : "text-dim/50"}`}
          >
            <span className={`mb-2 block size-2 ${current ? "bg-current" : past ? "bg-paper/40" : "border border-crease"}`} />
            {statusLabel(s)}
          </li>
        );
      })}
    </ol>
  );
}
