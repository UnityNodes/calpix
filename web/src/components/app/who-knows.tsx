import type { Status } from "@/lib/chain";
import { CAP_TERMS, debtPerLoan, type CapAction, type CapStage } from "@/lib/cap-terms";
import { units } from "@/lib/format";
import type { Run } from "@/lib/run-kit";
import { statusLabel } from "@/components/app/status-strip";

type Line = { who: string; knows: string; hidden: string; tone: string };

function answerOf(run: Run<CapAction, CapStage>) {
  if (run.done.includes("cure:read")) return "Last answer: covered.";
  if (run.done.includes("breach:read")) return "Last answer: short.";
  if (run.done.includes("calm:read")) return "Last answer: covered.";
  return "No check yet.";
}

export function WhoKnows({ run, status }: { run: Run<CapAction, CapStage>; status: Status }) {
  const lentA = run.done.includes("first:draw");
  const lentB = run.done.includes("second:draw");
  const total = run.totalOwed === null ? null : BigInt(run.totalOwed);
  const overCap = total !== null && total > CAP_TERMS.cap;
  const lines: Line[] = [
    {
      who: "Lender A",
      knows: lentA ? `Its own loan of ${units(CAP_TERMS.principal)} cUSDC and its cap of ${units(CAP_TERMS.cap)}. ${answerOf(run)}` : "Nothing yet.",
      hidden: lentB ? "Cannot read loan B or the total." : "",
      tone: run.done.includes("breach:read") && !run.done.includes("cure:read") ? "text-coral" : "text-paper/90",
    },
    {
      who: "Lender B",
      knows: lentB ? `Its own loan of ${units(CAP_TERMS.principal)} cUSDC.` : "Nothing yet.",
      hidden: lentB ? "Cannot read loan A, A's cap or the total." : "",
      tone: "text-paper/90",
    },
    {
      who: "Borrower",
      knows: total !== null && !run.done.includes("finish:close-otherId") ? `Total debt ${units(total)} cUSDC, ${overCap ? "over" : "under"} the cap of ${units(CAP_TERMS.cap)}.` : lentA && total === null ? `Its loan from A: ${units(debtPerLoan)} cUSDC with the fee.` : total !== null ? "Everything is repaid." : "Nothing yet.",
      hidden: "",
      tone: overCap ? "text-coral" : "text-tide",
    },
    {
      who: "Everyone else",
      knows: status === "None" ? "Nothing yet." : `A's loan is ${statusLabel(status)}.${lentB ? " B lends to the same address." : ""}`,
      hidden: status === "None" ? "" : "No amount and no cap in either agreement.",
      tone: "text-paper/90",
    },
  ];
  return (
    <section className="leaf p-5 md:p-6">
      <h2 className="font-display text-sm font-bold tracking-[0.12em] uppercase">Who knows what right now</h2>
      <dl className="mt-4">
        {lines.map((l) => (
          <div key={l.who} className="grid gap-1 border-t border-crease py-3.5 sm:grid-cols-[8rem_1fr] sm:gap-4">
            <dt className="text-sm text-dim">{l.who}</dt>
            <dd className="text-sm">
              <span className={l.tone}>{l.knows}</span>
              {l.hidden && <span className="mt-0.5 block text-xs text-dim">{l.hidden}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
