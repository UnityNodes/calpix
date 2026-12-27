import { readFileSync } from "node:fs";
import { ZamaSDK } from "@zama-fhe/sdk";
import { bscTestnet } from "@zama-fhe/sdk/chains";
import { createConfig } from "@zama-fhe/sdk/ethers";
import { node } from "@zama-fhe/sdk/node";
import { Wallet, JsonRpcProvider, Contract, parseUnits } from "ethers";

export const deployments = JSON.parse(readFileSync(new URL("../deployments/bsc-testnet.json", import.meta.url)));
export const RPC = process.env.BSC_SEND_RPC ?? "https://data-seed-prebsc-1-s1.bnbchain.org:8545";
export const GAS = { gasPrice: parseUnits("0.2", "gwei") };

export const provider = new JsonRpcProvider(RPC, 97);
const walletFor = (name) => (process.env[name] ? new Wallet(process.env[name], provider) : null);
export const lender = new Wallet(process.env.LENDER_PRIVATE_KEY ?? process.env.DEPLOYER_PRIVATE_KEY, provider);
export const borrower = walletFor("BORROWER_PRIVATE_KEY");
export const auditor = walletFor("AUDITOR_PRIVATE_KEY");

const TX_WAIT_MS = 180_000;
const RELAYER_WAIT_MS = 120_000;

export function within(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} did not answer in ${ms / 1000} s`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const STATUS = ["None", "Open", "Active", "MarginCall", "Liquidatable", "Liquidated", "Closed"];
export const CHECK = { Call: 1, Liquidation: 2, Close: 3 };
export const NO_CAP = 2n ** 64n - 1n;

const escrowAbi = [
  "function open((address borrower,address auditor,uint64 auditorUntil,address collateralToken,address debtToken,address priceFeed,uint32 cureWindow,uint32 term,uint32 maxPriceAge,uint16 penaltyBps),bytes32,bytes32,bytes32,bytes32,bytes32,bytes32,bytes) returns (uint256)",
  "function accept(uint256,bytes32)",
  "function termsHashOf(uint256) view returns (bytes32)",
  "function settleClose(uint256,bool,bytes)",
  "function closingOf(uint256) view returns (uint64,bytes32)",
  "function feeOf(uint256) view returns (bytes32)",
  "function postCollateral(uint256,bytes32,bytes)",
  "function draw(uint256)",
  "function repay(uint256,bytes32,bytes)",
  "function requestCheck(uint256,uint8)",
  "function publish(uint256)",
  "function settle(uint256,address,bool,bytes)",
  "function settleSeize(uint256,bool,bytes)",
  "function seizingOf(uint256) view returns (uint64,bytes32)",
  "function liquidate(uint256)",
  "function liquidateFromOf(uint256) view returns (uint64)",
  "error Superseded()",
  "error SeizureCooldown()",
  "function cureDeadlineOf(uint256) view returns (uint64)",
  "function agreementCount() view returns (uint256)",
  "function termsOf(uint256) view returns ((address lender,address borrower,address collateralToken,address debtToken,address priceFeed,uint32 cureWindow,uint32 term,uint32 maxPriceAge,uint16 penaltyBps,uint64 collateralScale,uint64 debtScale))",
  "function pendingOf(uint256,address) view returns (uint8,uint64,uint64)",
  "function checksLeft(uint256,address) view returns (uint256 left,uint64 resetsAt)",
  "function proposeAuditor(uint256,address,uint64)",
  "function acceptAuditor(uint256,address,uint64)",
  "function auditorOf(uint256) view returns ((address account,uint64 until,address proposed,uint64 proposedUntil))",
  "function statusOf(uint256) view returns (uint8)",
  "function pendingResult(uint256,address) view returns (bytes32)",
  "function collateralOf(uint256) view returns (bytes32)",
  "function debtOf(uint256) view returns (bytes32)",
  "function totalCapOf(uint256) view returns (bytes32)",
  "function principalOf(uint256) view returns (bytes32)",
  "function owedOf(address,address) view returns (bytes32)",
];
const ctokenAbi = [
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

const chain = { ...bscTestnet, network: RPC };
const sdks = new Map();

function sdkFor(user) {
  const known = sdks.get(user.address);
  if (known) return known;
  const sdk = new ZamaSDK(
    createConfig({
      chains: [chain],
      signer: user,
      relayers: { [chain.id]: node({ timeout: RELAYER_WAIT_MS }) },
      telemetry: "off",
    }),
  );
  sdks.set(user.address, sdk);
  return sdk;
}

export function finish() {
  for (const sdk of sdks.values()) sdk.terminate();
  sdks.clear();
  provider.destroy();
  process.exit(process.exitCode ?? 0);
}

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
  const { encryptedValues, inputProof } = await within(
    sdkFor(user).encrypt({
      values: values.map((value) => ({ type: "euint64", value })),
      contractAddress: contract,
      userAddress: user.address,
    }),
    RELAYER_WAIT_MS,
    "Zama relayer (encryption)",
  );
  return { handles: [...encryptedValues], proof: inputProof };
}

export async function userDecrypt(user, items) {
  const res = await within(
    sdkFor(user).decryption.decryptValues(items.map((i) => ({ encryptedValue: i.handle, contractAddress: i.contractAddress }))),
    RELAYER_WAIT_MS,
    "Zama relayer (private read)",
  );
  return items.map((i) => {
    if (res[i.handle] === undefined) throw new Error(`the relayer returned no value for ${i.handle}`);
    return BigInt(res[i.handle]);
  });
}

async function publicBit(caller, handle) {
  const t0 = Date.now();
  const res = await within(sdkFor(caller).decryption.decryptPublicValues([handle]), RELAYER_WAIT_MS, "Zama relayer (public decryption)");
  if (!(handle in res.clearValues)) throw new Error(`the relayer returned no value for ${handle}`);
  const bit = Boolean(res.clearValues[handle]);
  log(`public bit = ${bit} (${Date.now() - t0} ms via relayer)`);
  return { bit, proof: res.decryptionProof };
}

export async function settlePending(caller, id) {
  const { bit, proof } = await publicBit(caller, await escrow(caller).pendingResult(id, caller.address));
  await send("settle", escrow(caller).settle(id, caller.address, bit, proof, GAS));
  return bit;
}

export async function settleSeize(caller, id) {
  const [, handle] = await escrow(caller).seizingOf(id);
  const { bit, proof } = await publicBit(caller, handle);
  await send("settleSeize", escrow(caller).settleSeize(id, bit, proof, GAS));
  return bit;
}

async function settleClose(caller, id) {
  const [, handle] = await escrow(caller).closingOf(id);
  const { bit, proof } = await publicBit(caller, handle);
  await send("settleClose", escrow(caller).settleClose(id, bit, proof, GAS));
  return bit;
}

export async function acceptTerms(id) {
  const termsHash = await escrow(borrower).termsHashOf(id);
  await send("accept (bound to terms hash)", escrow(borrower).accept(id, termsHash, GAS));
}

async function readSealedBit(user, id) {
  const handle = await escrow(user).pendingResult(id, user.address);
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

