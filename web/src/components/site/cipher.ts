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
