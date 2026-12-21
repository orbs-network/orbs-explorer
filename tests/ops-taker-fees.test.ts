import assert from "node:assert/strict";
import { test } from "node:test";
import { configuredFees, takerFees } from "../apps/ops/src/lib/taker-fees";

test("pinned taker configuration includes universal and disabled DEXes", () => {
  const fees = Object.values(takerFees);
  assert.equal(fees.length, 40);
  assert.equal(fees.filter((f) => f.percent === 0.25).length, 22);
  assert.equal(fees.filter((f) => f.percent === 0).length, 16);
  assert.equal(fees.filter((f) => f.spot?.length === 21).length, 9);
  assert.deepEqual(takerFees.launch.spot, takerFees.quickswap.spot);
  assert.deepEqual(configuredFees("launch", ["4663"]), ["Spot 0%"]);
  assert.deepEqual(configuredFees("launch", [], "twap"), []);
  assert.deepEqual(configuredFees("quick", ["4663"]), ["Spot 0.25%"]);
  assert.deepEqual(configuredFees("quick", ["324"]), []);
  assert.deepEqual(configuredFees("pangolinDaas"), ["Disabled (0%)"]);
  assert.deepEqual(configuredFees("pangolin"), ["Spot 0%"]);
  assert.deepEqual(configuredFees("missing"), []);
});
test("network scope and legacy selection preserve configured differences", () => {
  assert.deepEqual(configuredFees("Kodiak"), [
    "Spot 0.17%",
    "TWAP (old) 0.17% on Berachain",
  ]);
  assert.deepEqual(configuredFees("kodiak", ["4663"], "twap"), []);
  assert.deepEqual(configuredFees("kodiak", ["4663", "80094"], "twap"), [
    "0.17% on Berachain",
  ]);
  assert.deepEqual(configuredFees("teaFi", ["137"], "twap"), ["0.25%"]);
  assert.deepEqual(configuredFees("retro", ["137"], "twap"), ["0%"]);
});
test("Spot and legacy TWAP show fee rates and applicable exemptions", () => {
  for (const id of ["pancake", "thena"]) {
    assert.deepEqual(configuredFees(id, ["56"], "spot"), ["0.25%"]);
    assert.deepEqual(configuredFees(id, ["56"], "twap"), ["0.25%"]);
    assert.deepEqual(configuredFees(id, ["56"]), [
      "Spot 0.25%",
      "TWAP (old) 0.25%",
    ]);
  }
  for (const product of ["spot", "twap"] as const)
    assert.deepEqual(configuredFees("blackhole", [], product), [
      "0.15%",
      "0% if either token is 0xcd94a87696fac69edae3a70fe5725307ae1c43f6",
    ]);
});
