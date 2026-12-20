import { formatEther } from "ethers";
import { auditor, borrower, ctoken, cusdcAddr, cwbnbAddr, lender, log, provider, userDecrypt } from "./lib.mjs";

const ZERO = "0x" + "0".repeat(64);

async function sealed(token, user) {
  const handle = await ctoken(token, user).confidentialBalanceOf(user.address);
  if (handle === ZERO) return 0n;
  const [v] = await userDecrypt(user, [{ handle, contractAddress: token }]);
  return v;
}

for (const [name, wallet] of [
  ["lender", lender],
  ["borrower", borrower],
  ["auditor", auditor],
]) {
  const tbnb = formatEther(await provider.getBalance(wallet.address));
  log(name.padEnd(9), wallet.address, `tBNB ${tbnb}`, `cWBNB ${await sealed(cwbnbAddr, wallet)}`, `cUSDC ${await sealed(cusdcAddr, wallet)}`);
}
