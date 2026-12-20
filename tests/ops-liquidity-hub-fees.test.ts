import assert from "node:assert/strict";
import { test } from "node:test";
import { liquidityHubFees } from "../apps/ops/src/lib/liquidity-hub-fees";

test("production deployments use a zero fixed fee and split surplus 90/10", () => {
  const deployments = {
    quick: [1, 137, 8453],
    spark: [14],
    Ramses: [42161],
    spooky: [42161, 146, 8453],
    swapx: [146],
    THENA: [56],
    Nami: [1, 56, 137, 146],
  };
  for (const [partner, chains] of Object.entries(deployments))
    for (const chain of chains)
      assert.deepEqual(liquidityHubFees(partner, [chain]), {
        fixedBps: 0,
        partnerShare: 90,
        userShare: 10,
      });
});

test("custom partner shares preserve explicit zero and literal unknown ID", () => {
  for (const partner of ["Lynex", "Yowie"])
    assert.deepEqual(liquidityHubFees(partner), {
      fixedBps: 0,
      partnerShare: 50,
      userShare: 50,
    });
  for (const partner of ["ef", "ht", "playground", "utila", "external"])
    assert.deepEqual(liquidityHubFees(partner), {
      fixedBps: 0,
      partnerShare: 0,
      userShare: 100,
    });
  assert.deepEqual(liquidityHubFees("unknown"), {
    fixedBps: 0,
    partnerShare: 100,
    userShare: 0,
  });
});

test("unlisted partners and unsupported networks have no confirmed split", () => {
  const unconfirmed = { fixedBps: 0, partnerShare: null, userShare: null };
  assert.deepEqual(liquidityHubFees("missing"), unconfirmed);
  assert.deepEqual(liquidityHubFees("QuickSwap", [56]), unconfirmed);
});
