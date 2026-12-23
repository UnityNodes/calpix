export const TERMS = {
  principal: 10_000_000n,
  fee: 100_000n,
  collateral: 30_000n,
  topUp: 4_000n,
  initBps: 17_400n,
  callBps: 15_300n,
  liqBps: 14_300n,
  penaltyBps: 500n,
  cureSeconds: 60,
  openUsd: 600n,
  dropUsd: 500n,
};

export const SEIZED = ((TERMS.principal + TERMS.fee) * (10_000n + TERMS.penaltyBps)) / (TERMS.dropUsd * 10_000n);
