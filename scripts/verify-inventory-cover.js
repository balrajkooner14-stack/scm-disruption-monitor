// The Overview reorder banner and the Inventory cards must show the same
// as-of-adjusted days of cover (lib/inventoryRisk.ts daysOfCover). v5.2 bug:
// the banner printed the order quantity ("57 d") beside cards showing 18 / 10.
require("./verify-alias");
const { calculateInventoryRisk, calculateOrderRecommendation, daysOfCover, reorderBanner } = require("../.verify/inventoryRisk.js");

let failed = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label} -> got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

const profile = {
  companyName: "Fixture Co",
  suppliers: [{ id: "s1", name: "Supplier One", country: "Vietnam", region: "Asia Pacific", category: "Parts", sharePercent: 100, leadTimeDays: 45 }],
  productLines: [
    { id: "g", name: "Gaskets", inventoryDaysOnHand: 60, reorderPointDays: 20, primarySupplierId: "s1" },
    { id: "v", name: "Valves", inventoryDaysOnHand: 40, reorderPointDays: 15, primarySupplierId: "s1" },
    { id: "h", name: "Hoses", inventoryDaysOnHand: 200, reorderPointDays: 20, primarySupplierId: "s1" },
  ],
  updatedAt: new Date(2026, 9, 1).toISOString(),
};
const now = new Date(2026, 10, 20, 12);
// Gaskets counted 42 days ago, Valves 30 days ago; the profile itself was saved
// 50 days ago, so a non-as-of countdown would give different numbers.
const snap = calculateInventoryRisk(profile, {}, 50, { inventoryAsOf: { g: "2026-10-09", v: "2026-10-21", h: "2026-11-20" }, now });
const cards = Object.fromEntries(snap.products.map(p => [p.productName, daysOfCover(p)]));
const banner = reorderBanner(snap.products);

check("cards: as-of-adjusted days of cover", cards, { Gaskets: 18, Valves: 10, Hoses: 200 });
check("banner lists the critical products", banner.items.map(i => i.productName), ["Gaskets", "Valves"]);
check("banner days == card days for every product it lists", banner.items.every(i => i.daysOfCover === cards[i.productName]), true);
check("banner figures", banner.items.map(i => i.daysOfCover), [18, 10]);
check("order quantity is a different number (what the banner used to show)",
  snap.products.filter(p => p.riskLevel === "critical").map(p => calculateOrderRecommendation(p).recommendedOrderQty), [57, 65]);
check("no compounding disruption", banner.compoundingDisruption, false);
const disrupted = reorderBanner(calculateInventoryRisk(profile, { "Asia Pacific": true }, 50, { inventoryAsOf: { g: "2026-10-09", v: "2026-10-21", h: "2026-11-20" }, now }).products);
check("disruption in the supplier region compounds", disrupted.compoundingDisruption, true);
check("unknown stock never reaches the banner",
  reorderBanner(calculateInventoryRisk(profile, {}, 50, { inventoryAsOf: { g: "2026-10-09" }, inventoryUnknown: ["v"], now }).products).items.map(i => i.productName), ["Gaskets"]);

if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all passed");
