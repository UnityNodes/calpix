"use client";

import { ArrowUpRightIcon, CheckIcon, CircleNotchIcon, XIcon } from "@phosphor-icons/react";
import { EXPLORER } from "@/lib/config";
import type { Step } from "@/lib/hooks";

export function Steps({ steps, error }: { steps: Step[]; error: string | null }) {
  if (!steps.length && !error) return null;
  return (
    <div className="mt-4 border-t border-crease pt-3 text-[13px]" aria-live="polite">
      <ul className="grid gap-1.5">
        {steps.map((s, i) => (
          <li key={`${s.label}-${i}`} className="flex items-center gap-2">
            {s.state === "running" && <CircleNotchIcon size={14} className="animate-spin text-peach" />}
            {s.state === "done" && <CheckIcon size={14} weight="bold" className="text-tide" />}
            {s.state === "failed" && <XIcon size={14} weight="bold" className="text-coral" />}
            <span className={s.state === "failed" ? "text-coral" : "text-paper/85"}>{s.label}</span>
            {s.hash && (
              <a
                href={`${EXPLORER}/tx/${s.hash}`}
                target="_blank"
                rel="noreferrer"
                className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] text-dim hover:text-peach"
              >
                {s.hash.slice(0, 10)}
                <ArrowUpRightIcon size={11} />
              </a>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-coral">{error}</p>}
    </div>
  );
}
