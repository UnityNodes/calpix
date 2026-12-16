import { readFileSync } from "node:fs";
import { createInstance } from "@zama-fhe/relayer-sdk/node";
import { Wallet, JsonRpcProvider, Contract, hexlify, parseEther, parseUnits } from "ethers";

const deployments = JSON.parse(readFileSync(new URL("../deployments/bsc-testnet.json", import.meta.url)));
const RPC = process.env.BSC_SEND_RPC ?? "https://data-seed-prebsc-1-s1.bnbchain.org:8545";
const GAS = { gasPrice: parseUnits("1", "gwei") };

const provider = new JsonRpcProvider(RPC, 97);
const lender = new Wallet(process.env.DEPLOYER_PRIVATE_KEY, provider);
const borrower = new Wallet(process.env.BORROWER_PRIVATE_KEY, provider);
const auditor = new Wallet(process.env.AUDITOR_PRIVATE_KEY, provider);

const STATUS = ["None", "Open", "Active", "MarginCall", "Liquidatable", "Liquidated", "Closed"];
const CHECK = { Call: 1, Liquidation: 2, Close: 3 };
const PRINCIPAL = 10_000_000n;
const COLLATERAL_WEI = parseEther("0.05");
const COLLATERAL_UNITS = 50_000n;

const escrowAbi = [
  "function open((address borrower,address auditor,uint64 auditorUntil,address collateralToken,address debtToken,address priceFeed,uint32 cureWindow,uint16 penaltyBps),bytes32,bytes32,bytes32,bytes32,bytes) returns (uint256)",
  "function accept(uint256)",
  "function postCollateral(uint256,bytes32,bytes)",
  "function draw(uint256)",
  "function repay(uint256,bytes32,bytes)",
  "function requestCheck(uint256,uint8)",
  "function settle(uint256,bool,bytes)",
  "function agreementCount() view returns (uint256)",
  "function statusOf(uint256) view returns (uint8)",
  "function pendingResult(uint256) view returns (bytes32)",
  "function collateralOf(uint256) view returns (bytes32)",
  "function debtOf(uint256) view returns (bytes32)",
];
const ctokenAbi = [
  "function setOperator(address,uint48)",
  "function wrap(address,uint256) returns (bytes32)",
  "function confidentialBalanceOf(address) view returns (bytes32)",
];
const erc20Abi = ["function approve(address,uint256) returns (bool)", "function mint(address,uint256)", "function deposit() payable"];
const feedAbi = ["function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)"];

const escrowAddr = deployments.CalpixEscrow;
const cwbnbAddr = deployments.ConfidentialWBNB;
const cusdcAddr = deployments.cUSDCMock;
const escrow = (w) => new Contract(escrowAddr, escrowAbi, w);
const ctoken = (addr, w) => new Contract(addr, ctokenAbi, w);
const erc20 = (addr, w) => new Contract(addr, erc20Abi, w);

const fhe = await createInstance({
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

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function send(label, txPromise) {
  const tx = await txPromise;
  const r = await tx.wait();
  if (r.status !== 1) throw new Error(`${label} failed ${tx.hash}`);
  log(label.padEnd(26), tx.hash, `gas ${r.gasUsed}`);
  return r;
}

async function encrypt(user, values) {
  const input = fhe.createEncryptedInput(escrowAddr, user.address);
  for (const v of values) input.add64(v);
  const { handles, inputProof } = await input.encrypt();
  return { handles: handles.map((h) => hexlify(h)), proof: hexlify(inputProof) };
}

async function userDecrypt(user, items) {
  const kp = fhe.generateKeypair();
  const start = Math.floor(Date.now() / 1000);
  const contracts = [...new Set(items.map((i) => i.contractAddress))];
  const eip = fhe.createEIP712(kp.publicKey, contracts, start, 1);
  const sig = await user.signTypedData(
    eip.domain,
    { UserDecryptRequestVerification: eip.types.UserDecryptRequestVerification },
    eip.message,
  );
  const res = await fhe.userDecrypt(items, kp.privateKey, kp.publicKey, sig.replace("0x", ""), contracts, user.address, start, 1);
  return items.map((i) => BigInt(res[i.handle]));
}

async function checkAndSettle(caller, id, kind) {
  await send(`requestCheck(${Object.keys(CHECK).find((k) => CHECK[k] === kind)})`, escrow(caller).requestCheck(id, kind, GAS));
  const handle = await escrow(caller).pendingResult(id);
  const t0 = Date.now();
  const res = await fhe.publicDecrypt([handle]);
  const result = Boolean(res.clearValues[handle]);
  log(`public bit = ${result} (${Date.now() - t0} ms via relayer)`);
  await send("settle", escrow(caller).settle(id, result, res.decryptionProof, GAS));
  return result;
}

async function status(id) {
  return STATUS[Number(await escrow(lender).statusOf(id))];
}

async function prepare() {
  const until = Math.floor(Date.now() / 1000) + 30 * 86400;
  await send("lender mint USDCMock", erc20(deployments.USDCMock, lender).mint(lender.address, PRINCIPAL * 2n, GAS));
  await send("lender approve", erc20(deployments.USDCMock, lender).approve(cusdcAddr, PRINCIPAL * 2n, GAS));
  await send("lender wrap → cUSDCMock", ctoken(cusdcAddr, lender).wrap(lender.address, PRINCIPAL * 2n, GAS));
  await send("lender operator cUSDC", ctoken(cusdcAddr, lender).setOperator(escrowAddr, until, GAS));
  await send("borrower deposit WBNB", erc20(deployments.WBNB, borrower).deposit({ value: COLLATERAL_WEI, ...GAS }));
  await send("borrower approve", erc20(deployments.WBNB, borrower).approve(cwbnbAddr, COLLATERAL_WEI, GAS));
  await send("borrower wrap → cWBNB", ctoken(cwbnbAddr, borrower).wrap(borrower.address, COLLATERAL_WEI, GAS));
  await send("borrower operator cWBNB", ctoken(cwbnbAddr, borrower).setOperator(escrowAddr, until, GAS));
  await send("borrower operator cUSDC", ctoken(cusdcAddr, borrower).setOperator(escrowAddr, until, GAS));
}

async function main() {
  const [, answer] = await new Contract(deployments.priceFeedBNBUSD, feedAbi, provider).latestRoundData();
  log(`BNB/USD ${Number(answer) / 1e8}; collateral 0.05 BNB ≈ $${(Number(answer) / 1e8 * 0.05).toFixed(2)}, loan $10, initial ratio 174%`);

  await prepare();

  const terms = await encrypt(lender, [PRINCIPAL, 17_400n, 15_300n, 14_300n]);
  const params = {
    borrower: borrower.address,
    auditor: auditor.address,
    auditorUntil: Math.floor(Date.now() / 1000) + 7 * 86400,
    collateralToken: cwbnbAddr,
    debtToken: cusdcAddr,
    priceFeed: deployments.priceFeedBNBUSD,
    cureWindow: 12 * 3600,
    penaltyBps: 500,
  };
  await send("open (encrypted terms)", escrow(lender).open(params, ...terms.handles, terms.proof, GAS));
  const id = await escrow(lender).agreementCount();
  log(`agreement #${id} status ${await status(id)}`);

  await send("accept", escrow(borrower).accept(id, GAS));
  const col = await encrypt(borrower, [COLLATERAL_UNITS]);
  await send("postCollateral (encrypted)", escrow(borrower).postCollateral(id, col.handles[0], col.proof, GAS));
  await send("draw", escrow(borrower).draw(id, GAS));
  log(`status ${await status(id)}`);

  const [collateral, debt, cusdc] = await userDecrypt(borrower, [
    { handle: await escrow(borrower).collateralOf(id), contractAddress: escrowAddr },
    { handle: await escrow(borrower).debtOf(id), contractAddress: escrowAddr },
    { handle: await ctoken(cusdcAddr, borrower).confidentialBalanceOf(borrower.address), contractAddress: cusdcAddr },
  ]);
  log(`borrower sees: collateral ${collateral} units, debt ${debt}, cUSDC balance ${cusdc}`);
  const [auditDebt] = await userDecrypt(auditor, [{ handle: await escrow(auditor).debtOf(id), contractAddress: escrowAddr }]);
  log(`auditor sees: debt ${auditDebt}`);

  await checkAndSettle(lender, id, CHECK.Call);
  log(`status after call check ${await status(id)}`);

  const pay = await encrypt(borrower, [PRINCIPAL]);
  await send("repay (encrypted)", escrow(borrower).repay(id, pay.handles[0], pay.proof, GAS));
  await checkAndSettle(borrower, id, CHECK.Close);
  log(`status after close ${await status(id)}`);

  const [cwbnb] = await userDecrypt(borrower, [
    { handle: await ctoken(cwbnbAddr, borrower).confidentialBalanceOf(borrower.address), contractAddress: cwbnbAddr },
  ]);
  log(`borrower cWBNB back: ${cwbnb} units`);

  const ok = collateral === COLLATERAL_UNITS && debt === PRINCIPAL && auditDebt === PRINCIPAL && cwbnb === COLLATERAL_UNITS;
  log(ok && (await status(id)) === "Closed" ? "E2E OK" : "E2E MISMATCH");
  if (!ok) process.exitCode = 1;
}

await main();
