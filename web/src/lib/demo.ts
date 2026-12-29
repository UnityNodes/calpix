export const DEMO_VIDEO = {
  src: "/demo/calpix-demo-v7.mp4",
  captions: "/demo/captions-v7.en.vtt",
  poster: "/demo/poster.jpg",
  width: 1920,
  height: 1080,
  seconds: 173.87,
  agreement: 20,
  escrow: "0x92207D19523E8241c7B1eAcA210FfA191b6022EA",
};

export type Chapter = { at: number; title: string; body: string };

export const CHAPTERS: Chapter[] = [
  { at: 0, title: "The attack", body: "31 public checks pin a borrower's call price to within $10." },
  { at: 16.47, title: "The same checks, sealed", body: "On Calpix each answer stays between the two parties until the margin call." },
  { at: 29.23, title: "Why desks lend off chain", body: "A visible liquidation line shows traders where you become a forced seller." },
  { at: 46.57, title: "Two wallets in one tab", body: "The browser makes both keys and encrypts the terms itself." },
  { at: 64.7, title: "Collateral and the draw", body: "The escrow checks the opening ratio on ciphertexts and pays out." },
  { at: 79.5, title: "A check nobody else reads", body: "The answer comes back sealed and the public status stays put." },
  { at: 93, title: "Margin call, then liquidation", body: "The price drops, one bit goes public, the 60-second window closes." },
  { at: 114.9, title: "What the parties can read", body: "The lender decrypts the principal, the collateral and the three lines." },
  { at: 124.9, title: "One cap across two lenders", body: "Lender A learns one bit: the borrower is over the cap." },
  { at: 146.9, title: "Proof", body: "No owner, no upgrade key, tests in CI, a threat model." },
];

export function chapterAt(time: number, chapters: Chapter[] = CHAPTERS) {
  const next = chapters.findIndex((c) => c.at > time + 0.05);
  return next === -1 ? chapters.length - 1 : Math.max(0, next - 1);
}

export function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
