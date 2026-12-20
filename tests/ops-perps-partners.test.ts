import assert from "node:assert/strict";
import { test } from "node:test";
import { perpsPartnerRows } from "../apps/ops/src/lib/perps-partners";

const snapshots = [
  {
    partnerId: "quickswap",
    partnerChainKey: "quickswap:137",
    chainId: "137",
    timestamp: "2026-12-20T13:45:00Z",
    grossOpenInterestMicros: 4000000,
    openPositionCount: 2,
    totalEquityMicros: 5000000,
  },
  {
    partnerId: "quickswap",
    partnerChainKey: "quickswap:8453",
    chainId: "8453",
    timestamp: "2026-12-20T13:40:00Z",
    grossOpenInterestMicros: 0,
    openPositionCount: 0,
  },
];

test("network search keeps full partner totals and marks incomplete metrics", () => {
  const rows = perpsPartnerRows(snapshots, "Base", false, false);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].networks.length, 2);
  assert.equal(rows[0].grossOpenInterestMicros, 4000000);
  assert.equal(rows[0].totalEquityMicros, undefined);
  assert.equal(rows[0].openPositionCount, 2);
  assert.equal(rows[0].reported, Date.parse(snapshots[1].timestamp));
});

test("network view keeps zero positions until explicitly hidden", () => {
  const rows = perpsPartnerRows(snapshots, "8453", true, false);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].grossOpenInterestMicros, 0);
  assert.equal(perpsPartnerRows(snapshots, "8453", true, true).length, 0);
});

test("Perps websites are searchable in both partner and network views", () => {
  for (const split of [false, true]) {
    const rows = perpsPartnerRows(snapshots, "qperps.exchange", split, false);
    assert.equal(rows.length, split ? 2 : 1);
    for (const row of rows)
      assert.equal(row.site?.url, "https://www.qperps.exchange");
  }
  const [unknown] = perpsPartnerRows(
    [{ ...snapshots[0], partnerId: "new" }],
    "",
    false,
    false,
  );
  assert.equal(unknown.site, undefined);
});
