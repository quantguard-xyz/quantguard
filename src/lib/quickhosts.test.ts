import assert from "node:assert/strict";
import { test } from "node:test";
import { quickHostsFor } from "./quickhosts";

const D = "quantguard.xyz";
const RPC = "rpc.mainnet.chain.robinhood.com";
const EXP = "robinhoodchain.blockscout.com";

test("own domain is hidden until it is live, the fallback takes its place", () => {
  assert.deepEqual(quickHostsFor(false, D, [RPC], EXP), [EXP, RPC]);
  assert.deepEqual(quickHostsFor(false, D, [RPC, EXP]), [RPC, EXP]);
  assert.deepEqual(quickHostsFor(false, D, [D, RPC]), [RPC]);
});

test("own domain leads once it is live, without repeats", () => {
  assert.deepEqual(quickHostsFor(true, D, [RPC], EXP), [D, RPC]);
  assert.deepEqual(quickHostsFor(true, D, [RPC, EXP], EXP), [D, RPC, EXP]);
});
