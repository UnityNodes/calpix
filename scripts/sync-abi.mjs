import { readFileSync, writeFileSync } from "node:fs";

const artifact = new URL("../out/CalpixEscrow.sol/CalpixEscrow.json", import.meta.url);
const target = new URL("../web/src/lib/escrow-abi.ts", import.meta.url);
const { abi } = JSON.parse(readFileSync(artifact, "utf8"));
const wanted = `export const escrowAbi = ${JSON.stringify(abi)} as const;\n`;

if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== wanted) {
    console.error("web/src/lib/escrow-abi.ts does not match the compiled contract. Run: node scripts/sync-abi.mjs");
    process.exit(1);
  }
  console.log("web ABI matches the compiled contract");
} else {
  writeFileSync(target, wanted);
  console.log("web/src/lib/escrow-abi.ts written");
}
