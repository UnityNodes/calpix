export const LAB = {
  debt: 10_000,
  callBps: 15_300,
  bps: 10_000,
  from: 700,
  to: 400,
  step: 10,
  collateral: { min: 22, max: 38, start: 30 },
} as const;

export const PRICES: number[] = Array.from({ length: (LAB.from - LAB.to) / LAB.step + 1 }, (_, i) => LAB.from - i * LAB.step);

export type Bracket = { lo: number | null; hi: number | null };

export function shortAt(collateral: number, price: number) {
  return collateral * price * LAB.bps < LAB.debt * LAB.callBps;
}

export function callPrice(collateral: number) {
  return (LAB.debt * LAB.callBps) / (LAB.bps * collateral);
}

export function crossingAt(collateral: number) {
  return PRICES.findIndex((price) => shortAt(collateral, price));
}

export function bracket(collateral: number, checks: number): Bracket {
  return PRICES.slice(0, checks).reduce<Bracket>(
    (known, price) =>
      shortAt(collateral, price)
        ? { lo: known.lo === null || price > known.lo ? price : known.lo, hi: known.hi }
        : { lo: known.lo, hi: known.hi === null || price < known.hi ? price : known.hi },
    { lo: null, hi: null },
  );
}
