import { test } from "node:test";
import assert from "node:assert/strict";
import { BRAND, TOKEN, buyUrl, chartUrl, isAddress } from "../config/brand";

test("the published token address switches the site to its live state", () => {
  assert.ok(isAddress(BRAND.ca));
  assert.equal(TOKEN.isLive, true);
  assert.equal(TOKEN.explorerUrl, `https://robinhoodchain.blockscout.com/token/${BRAND.ca}`);
  assert.equal(buyUrl(), `https://ponsfamily.com/launchpad/${BRAND.ca.toLowerCase()}`);
  assert.equal(chartUrl(BRAND.ca), `https://www.dextools.io/app/en/robinhood/pair-explorer/${BRAND.ca.toLowerCase()}`);
});

test("anything that is not an address gives no chart link", () => {
  assert.equal(chartUrl("TBA"), null);
});
