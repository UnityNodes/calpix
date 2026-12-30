export const CAP_TERMS = {
  principal: 500_000n,
  fee: 5_000n,
  collateral: 1_600n,
  cap: 800_000n,
  repaidToB: 300_000n,
  initBps: 17_400n,
  callBps: 15_300n,
  liqBps: 14_300n,
  penaltyBps: 500,
  cureSeconds: 900,
  priceUsd: 600n,
};

export type CapAction = "wallets" | "first" | "calm" | "second" | "breach" | "cure" | "finish";
export type CapStage = "ready" | "capped" | "calm" | "over" | "called" | "cured" | "closed";

export const CAP_FLOW: Record<CapAction, { from: Array<CapStage | null>; to: CapStage }> = {
  wallets: { from: [null], to: "ready" },
  first: { from: ["ready"], to: "capped" },
  calm: { from: ["capped"], to: "calm" },
  second: { from: ["calm"], to: "over" },
  breach: { from: ["over"], to: "called" },
  cure: { from: ["called"], to: "cured" },
  finish: { from: ["cured"], to: "closed" },
};

export const debtPerLoan = CAP_TERMS.principal + CAP_TERMS.fee;
export const totalAfterBoth = debtPerLoan * 2n;
export const totalAfterRepay = totalAfterBoth - CAP_TERMS.repaidToB;
export const ratioBps = (CAP_TERMS.collateral * CAP_TERMS.priceUsd * 10_000n) / debtPerLoan;
