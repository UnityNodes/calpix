import { Wallet } from "ethers";
import { deployments, escrow, escrowAddr, provider, userDecrypt } from "./lib.mjs";
const demo = new Wallet(deployments.demoAuditorPrivateKey, provider);
for (const id of [2n, 3n]) {
  const e = escrow(demo);
  const handles = [await e.principalOf(id), await e.feeOf(id), await e.totalCapOf(id)];
  const v = await userDecrypt(demo, handles.map((handle) => ({ handle, contractAddress: escrowAddr })));
  console.log(`#${id} principal ${v[0]} fee ${v[1]} cap ${v[2]}`);
}
