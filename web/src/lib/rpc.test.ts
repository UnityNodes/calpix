import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient, custom } from "viem";
import { acrossNodes, isNodeBusy, whileNodesBusy } from "./rpc.ts";

const rejected = (message: string) => Object.assign(new Error(message), { code: -32003 });

function node(answer: () => string) {
  const seen = { calls: 0 };
  const transport = custom({ request: async () => { seen.calls++; return answer(); } }, { retryCount: 0 });
  return { seen, transport };
}

const send = (nodes: ReturnType<typeof node>[]) =>
  createClient({ transport: acrossNodes(nodes.map((n) => n.transport)) }).request({ method: "eth_sendRawTransaction", params: ["0x01"] } as never);

test("a node with a full pool hands the transaction to the next node", async () => {
  const full = node(() => { throw rejected("txpool is full"); });
  const free = node(() => "0xhash");
  assert.equal(await send([full, free]), "0xhash");
  assert.equal(free.seen.calls, 1);
});

test("a transaction the chain refuses is not offered to other nodes", async () => {
  const strict = node(() => { throw rejected("nonce too low"); });
  const other = node(() => "0xhash");
  await assert.rejects(send([strict, other]));
  assert.equal(other.seen.calls, 0);
});

test("waits and tries again only while every node is busy", async () => {
  let tries = 0;
  const work = async () => { if (++tries < 3) throw rejected("txpool is full"); return "sent"; };
  assert.equal(await whileNodesBusy(work, 5, 1), "sent");
  assert.equal(tries, 3);
  let refused = 0;
  await assert.rejects(whileNodesBusy(async () => { refused++; throw rejected("nonce too low"); }, 5, 1));
  assert.equal(refused, 1);
  await assert.rejects(whileNodesBusy(async () => { throw rejected("txpool is full"); }, 2, 1), (e) => isNodeBusy(e));
});
