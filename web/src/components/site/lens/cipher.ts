const HEX = "0123456789abcdef";

export function cipherOf(text: string, seed: number) {
  let x = seed * 2654435761;
  let out = "";
  for (const ch of text) {
    if (ch === " ") {
      out += " ";
      continue;
    }
    x = (x * 1103515245 + 12345) >>> 0;
    out += HEX[x % 16];
  }
  return out;
}

export const TERMS = {
  collateral: 0.03,
  principal: 10,
  open: 174,
  call: 153,
  liq: 143,
};

export function ratioAt(price: number) {
  return ((TERMS.collateral * price) / TERMS.principal) * 100;
}

export type Verdict = "covered" | "call" | "liquidatable";

export function verdictAt(ratio: number): Verdict {
  if (ratio >= TERMS.call) return "covered";
  if (ratio >= TERMS.liq) return "call";
  return "liquidatable";
}
