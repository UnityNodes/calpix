import { readFileSync } from "node:fs";
import { createInstance } from "@zama-fhe/relayer-sdk/node";
import { Wallet, JsonRpcProvider, Contract, hexlify, parseUnits } from "ethers";

export const deployments = JSON.parse(readFileSync(new URL("../deployments/bsc-testnet.json", import.meta.url)));
export const RPC = process.env.BSC_SEND_RPC ?? "https://data-seed-prebsc-1-s1.bnbchain.org:8545";
export const GAS = { gasPrice: parseUnits("0.2", "gwei") };

export const provider = new JsonRpcProvider(RPC, 97);
const walletFor = (name) => (process.env[name] ? new Wallet(process.env[name], provider) : null);
export const lender = new Wallet(process.env.DEPLOYER_PRIVATE_KEY, provider);
export const borrower = walletFor("BORROWER_PRIVATE_KEY");
export const auditor = walletFor("AUDITOR_PRIVATE_KEY");

export const TX_WAIT_MS = 180_000;
export const RELAYER_WAIT_MS = 120_000;

export function within(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} did not answer in ${ms / 1000} s`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export const STATUS = ["None", "Open", "Active", "MarginCall", "Liquidatable", "Liquidated", "Closed"];
export const CHECK = { Call: 1, Liquidation: 2, Close: 3 };
export const NO_CAP = 2n ** 64n - 1n;

export const escrowAbi = [
  "function open((address borrower,address auditor,uint64 auditorUntil,address collateralToken,address debtToken,address priceFeed,uint32 cureWindow,uint32 term,uint32 maxPriceAge,uint16 penaltyBps),bytes32,bytes32,bytes32,bytes32,bytes32,bytes32,bytes) returns (uint256)",
  "function accept(uint256,bytes32)",
  "function termsHashOf(uint256) view returns (bytes32)",
  "function settleClose(uint256,bool,bytes)",
  "function closingOf(uint256) view returns (uint64,bytes32)",
  "function feeOf(uint256) view returns (bytes32)",
  "function dueAtOf(uint256) view returns (uint64)",
  "function postCollateral(uint256,bytes32,bytes)",
  "function draw(uint256)",
  "function repay(uint256,bytes32,bytes)",
  "function requestCheck(uint256,uint8)",
  "function publish(uint256)",
  "function settle(uint256,bool,bytes)",
  "function liquidate(uint256)",
  "function cureDeadlineOf(uint256) view returns (uint64)",
  "function agreementCount() view returns (uint256)",
  "function termsOf(uint256) view returns ((address lender,address borrower,address collateralToken,address debtToken,address priceFeed,uint32 cureWindow,uint32 term,uint32 maxPriceAge,uint16 penaltyBps,uint64 collateralScale,uint64 debtScale))",
  "function pendingOf(uint256) view returns (uint8,uint64,uint64)",
  "function checksLeft(uint256,address) view returns (uint256 left,uint64 resetsAt)",
  "function proposeAuditor(uint256,address,uint64)",
  "function acceptAuditor(uint256,address,uint64)",
  "function auditorOf(uint256) view returns ((address account,uint64 until,address proposed,uint64 proposedUntil))",
  "function statusOf(uint256) view returns (uint8)",
  "function pendingResult(uint256) view returns (bytes32)",
  "function collateralOf(uint256) view returns (bytes32)",
  "function debtOf(uint256) view returns (bytes32)",
  "function totalCapOf(uint256) view returns (bytes32)",
  "function principalOf(uint256) view returns (bytes32)",
  "function owedOf(address,address) view returns (bytes32)",
];
export const ctokenAbi = [
  "function setOperator(address,uint48)",
  "function wrap(address,uint256) returns (bytes32)",
  "function confidentialBalanceOf(address) view returns (bytes32)",
  "function confidentialTransfer(address,bytes32,bytes) returns (bytes32)",
];
export const erc20Abi = ["function approve(address,uint256) returns (bool)", "function mint(address,uint256)", "function deposit() payable"];
export const feedAbi = ["function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)"];

export const escrowAddr = deployments.CalpixEscrow;
export const cwbnbAddr = deployments.ConfidentialWBNB;
export const cusdcAddr = deployments.cUSDCMock;
export const escrow = (w) => new Contract(escrowAddr, escrowAbi, w);
export const ctoken = (addr, w) => new Contract(addr, ctokenAbi, w);
export const erc20 = (addr, w) => new Contract(addr, erc20Abi, w);

export const fhe = await createInstance({
  chainId: 97,
  gatewayChainId: 10901,
  network: RPC,
  relayerUrl: "https://relayer.testnet.zama.org",
  aclContractAddress: "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
  kmsContractAddress: "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB",
  inputVerifierContractAddress: "0xDd378841F0125656b97818d9d371e1027Df4c424",
  verifyingContractAddressDecryption: "0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478",
  verifyingContractAddressInputVerification: "0x483b9dE06E4E4C7D35CCf5837A1668487406D955",
});

export const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

export async function send(label, txPromise) {
  const tx = await txPromise;
  const r = await tx.wait(1, TX_WAIT_MS);
  if (!r) throw new Error(`${label} was not mined in ${TX_WAIT_MS / 1000} s, ${tx.hash}`);
  if (r.status !== 1) throw new Error(`${label} failed ${tx.hash}`);
  log(label.padEnd(26), tx.hash, `gas ${r.gasUsed}`);
  return r;
}

export async function encrypt(user, values, contract = escrowAddr) {
  const input = fhe.createEncryptedInput(contract, user.address);
  for (const v of values) input.add64(v);
  const { handles, inputProof } = await input.encrypt();
  return { handles: handles.map((h) => hexlify(h)), proof: hexlify(inputProof) };
}

export async function userDecrypt(user, items) {
  const kp = fhe.generateKeypair();
  const start = Math.floor(Date.now() / 1000);
  const contracts = [...new Set(items.map((i) => i.contractAddress))];
  const eip = fhe.createEIP712(kp.publicKey, contracts, start, 1);
  const sig = await user.signTypedData(
    eip.domain,
    { UserDecryptRequestVerification: eip.types.UserDecryptRequestVerification },
    eip.message,
  );
  const res = await within(
    fhe.userDecrypt(items, kp.privateKey, kp.publicKey, sig.replace("0x", ""), contracts, user.address, start, 1),
    RELAYER_WAIT_MS,
    "Zama relayer (private read)",
  );
  return items.map((i) => BigInt(res[i.handle]));
}

export async function settlePending(caller, id) {
  const handle = await escrow(caller).pendingResult(id);
  const t0 = Date.now();
  const res = await within(fhe.publicDecrypt([handle]), RELAYER_WAIT_MS, "Zama relayer (public decryption)");
  if (!(handle in res.clearValues)) throw new Error(`the relayer returned no value for ${handle}`);
  const result = Boolean(res.clearValues[handle]);
  log(`public bit = ${result} (${Date.now() - t0} ms via relayer)`);
  await send("settle", escrow(caller).settle(id, result, res.decryptionProof, GAS));
  return result;
}

export async function settleClose(caller, id) {
  const [, handle] = await escrow(caller).closingOf(id);
  const t0 = Date.now();
  const res = await within(fhe.publicDecrypt([handle]), RELAYER_WAIT_MS, "Zama relayer (public decryption)");
  const repaid = Boolean(res.clearValues[handle]);
  log(`public bit = ${repaid} (${Date.now() - t0} ms via relayer)`);
  await send("settleClose", escrow(caller).settleClose(id, repaid, res.decryptionProof, GAS));
  return repaid;
}

export async function acceptTerms(id) {
  const termsHash = await escrow(borrower).termsHashOf(id);
  await send("accept (bound to terms hash)", escrow(borrower).accept(id, termsHash, GAS));
}

export async function readSealedBit(user, id) {
  const handle = await escrow(user).pendingResult(id);
  const t0 = Date.now();
  const [v] = await userDecrypt(user, [{ handle, contractAddress: escrowAddr }]);
  const bit = v !== 0n;
  log(`sealed bit = ${bit}, read by ${user.address.slice(0, 8)} only (${Date.now() - t0} ms)`);
  return bit;
}

function actionable(kind, st, short, cureDeadline) {
  if (kind === CHECK.Liquidation) return short;
  if (st === "Active") return short;
  if (st === "Liquidatable") return !short;
  if (st === "MarginCall") return !short || BigInt(Math.floor(Date.now() / 1000)) >= cureDeadline;
  return false;
}

export async function checkAndSettle(caller, id, kind) {
  const name = Object.keys(CHECK).find((k) => CHECK[k] === kind);
  await send(`requestCheck(${name})`, escrow(caller).requestCheck(id, kind, GAS));
  if (kind === CHECK.Close) return settleClose(caller, id);
  const short = await readSealedBit(caller, id);
  const st = await status(id);
  const deadline = await escrow(caller).cureDeadlineOf(id);
  if (!actionable(kind, st, short, deadline)) {
    log(`nothing to act on, the bit stays sealed and status stays ${st}`);
    return short;
  }
  await send("publish", escrow(caller).publish(id, GAS));
  return settlePending(caller, id);
}

export async function status(id) {
  return STATUS[Number(await escrow(lender).statusOf(id))];
}

