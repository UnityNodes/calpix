import type { Status } from "@/lib/chain";
import type { Tone } from "./glyph";

export function publicBit(status: Status): { text: string; tone: Tone; says: string } {
  switch (status) {
    case "Active":
      return { text: "0", tone: "tide", says: "no margin call in force" };
    case "MarginCall":
      return { text: "1", tone: "coral", says: "below the call line" };
    case "Liquidatable":
      return { text: "1", tone: "coral", says: "below the liquidation line" };
    case "Liquidated":
      return { text: "1", tone: "coral", says: "liquidated" };
    case "Closed":
      return { text: "0", tone: "dim", says: "repaid and closed" };
    default:
      return { text: "–", tone: "peach", says: "no check yet" };
  }
}
