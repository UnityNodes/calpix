import { readFileSync } from "node:fs";
import { Contract, JsonRpcProvider, keccak256 } from "ethers";

const root = new URL("..", import.meta.url).pathname;
const strict = process.argv.includes("--strict");
const network = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "testnet";
const config = JSON.parse(readFileSync(`${root}deployments/bsc-${network}.config.json`, "utf8"));
const provider = new JsonRpcProvider(config.rpc, config.chainId, { staticNetwork: true });

const results = [];
const record = (state, check, detail) => results.push({ state, check, detail });

function zamaAddresses(chainId) {
  const src = readFileSync(`${root}dependencies/@fhevm-solidity-0.14.9/config/ZamaConfig.sol`, "utf8");
  const fn = chainId === 56 ? "_getBscConfig" : "_getBscTestnetConfig";
  const body = src.slice(src.indexOf(`function ${fn}()`)).split("}")[0] + "}";
  const pick = (name) => body.match(new RegExp(`${name}:\\s*(0x[0-9a-fA-F]{40})`))[1];
  return { ACL: pick("ACLAddress"), Coprocessor: pick("CoprocessorAddress"), KMSVerifier: pick("KMSVerifierAddress") };
}

async function hasCode(address) {
  return (await provider.getCode(address)) !== "0x";
}

async function checkZama() {
  for (const [name, address] of Object.entries(zamaAddresses(config.chainId))) {
    const ok = await hasCode(address);
    record(ok ? "pass" : "fail", `Zama ${name} deployed`, `${address}${ok ? "" : " has no code"}`);
  }
}

async function checkFeed() {
  const feed = new Contract(config.priceFeed, ["function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)", "function decimals() view returns (uint8)", "function description() view returns (string)"], provider);
  const [, answer, , updatedAt] = await feed.latestRoundData();
  const decimals = Number(await feed.decimals());
  const age = Math.floor(Date.now() / 1000) - Number(updatedAt);
  const name = await feed.description().catch(() => config.priceFeed);
  record(answer > 0n ? "pass" : "fail", "price feed answers", `${name}: ${Number(answer) / 10 ** decimals} USD, ${decimals} decimals`);
  record(age <= config.maxPriceAgeSeconds ? "pass" : "fail", "price is fresh", `${age} s old, agreements accept at most ${config.maxPriceAgeSeconds} s`);
}

const REGISTRY_ABI = [
  "function getConfidentialTokenAddress(address) view returns (bool, address)",
  "function isConfidentialTokenValid(address) view returns (bool)",
];
const TOKEN_ABI = ["function decimals() view returns (uint8)", "function symbol() view returns (string)"];

async function wrapperFor(role, underlying) {
  if (!config.wrappersRegistry) {
    record("not yet", `${role} wrapper from Zama's registry`, `no Zama wrappers registry published for chain ${config.chainId}`);
    return null;
  }
  const registry = new Contract(config.wrappersRegistry, REGISTRY_ABI, provider);
  const [valid, wrapper] = await registry.getConfidentialTokenAddress(underlying);
  if (valid) {
    const symbol = await new Contract(wrapper, TOKEN_ABI, provider).symbol();
    record("pass", `${role} wrapper from Zama's registry`, `${symbol} ${wrapper}`);
    return wrapper;
  }
  const own = config.ownWrappers?.[role];
  if (own) {
    record("warn", `${role} wrapper from Zama's registry`, `none registered for ${underlying}; using this repo's wrapper ${own}, testnet only`);
    return own;
  }
  record("not yet", `${role} wrapper from Zama's registry`, `none registered for ${underlying}`);
  return null;
}

async function checkTokens() {
  const collateral = await wrapperFor("collateral", config.collateralUnderlying);
  const debt = await wrapperFor("debt", config.debtUnderlying);
  if (!collateral || !debt) return;
  const c = Number(await new Contract(collateral, TOKEN_ABI, provider).decimals());
  const d = Number(await new Contract(debt, TOKEN_ABI, provider).decimals());
  const gap = Math.abs(c - d);
  record(gap <= 5 ? "pass" : "fail", "token decimals within the escrow's range", `collateral ${c}, debt ${d}, gap ${gap} (at most 5)`);
}

async function checkChain() {
  const served = Number(await provider.send("eth_chainId", []));
  record(served === config.chainId ? "pass" : "fail", "RPC serves the configured chain", `${config.rpc} answers chain ${served}, config says ${config.chainId}`);
}

async function checkEscrow() {
  if (!config.escrow) {
    record("not yet", "CalpixEscrow deployed", "not deployed on this chain");
    return;
  }
  const onChain = await provider.getCode(config.escrow);
  const built = JSON.parse(readFileSync(`${root}out/CalpixEscrow.sol/CalpixEscrow.json`, "utf8")).deployedBytecode.object;
  const same = keccak256(onChain) === keccak256(built);
  record(same ? "pass" : "fail", "CalpixEscrow bytecode matches this repo", `${config.escrow}${same ? "" : " differs from out/CalpixEscrow.sol (run forge build at this commit)"}`);
}

for (const step of [checkChain, checkZama, checkFeed, checkTokens, checkEscrow]) {
  try {
    await step();
  } catch (e) {
    record("fail", step.name, e.shortMessage ?? e.message);
  }
}

console.log(`preflight for BSC ${network} (chain ${config.chainId})`);
for (const r of results) console.log(`${r.state.padEnd(8)} ${r.check}: ${r.detail}`);
const failed = results.filter((r) => r.state === "fail").length;
const pending = results.filter((r) => r.state === "not yet").length;
console.log(failed ? `${failed} check(s) failed` : pending ? `ready except ${pending} item(s) that do not exist on this chain yet` : "ready");
process.exitCode = failed || (strict && pending) ? 1 : 0;
