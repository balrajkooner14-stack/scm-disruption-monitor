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

// v5.2: every AI prompt and in-app figure reads currentDaysOnHand(), the same
// number the cards and banner show. Before, the advisor sent the raw stored
// inventoryDaysOnHand (60 / 40 here) while the banner said 18 / 10.
const { advisorProductSummary, currentDaysOnHand, stockContext, stockDatesFor } = require("../.verify/inventoryRisk.js");
const { scoreEventsForProfile } = require("../.verify/scoreEvents.js");
const { buildGraph, simulateDisruptionRisk } = require("../.verify/supplyChainGraph.js");
const asOf = { g: "2026-10-09", v: "2026-10-21", h: "2026-11-20" };
// What the advisor route builds from the request: stock dates + the user's local date.
const serverCtx = stockContext(profile, { inventoryAsOf: asOf, today: "2026-11-20" }, now);
const summary = advisorProductSummary(profile.productLines, serverCtx);
const summaryDays = Object.fromEntries(summary.split("\n").map(l => {
  const m = l.match(/^- (.+): (\d+) days inventory on hand/);
  return [m[1], Number(m[2])];
}));
check("advisor product summary days == card days", summaryDays, cards);
check("advisor summary days == banner days for every banner product",
  banner.items.every(i => summaryDays[i.productName] === i.daysOfCover), true);
check("advisor summary text unchanged apart from the number", summary.split("\n")[0], "- Gaskets: 18 days inventory on hand, reorder at 20 days");
check("raw stored figures are not sent", /\b(60|40) days inventory/.test(summary), false);
// The server runs in UTC: a US evening request is already the next UTC day.
// `today` (the user's date) wins over the server clock.
const serverNextDay = new Date(2026, 10, 21, 3);
check("user's local date wins over the server clock",
  currentDaysOnHand(profile.productLines[0], stockContext(profile, { inventoryAsOf: asOf, today: "2026-11-20" }, serverNextDay)), 18);
check("stockDatesFor carries the user's local date", stockDatesFor({ inventoryAsOf: asOf }, now).today, "2026-11-20");
check("no stock date: counts down from the profile update, like the cards",
  currentDaysOnHand(profile.productLines[2], stockContext(profile, null, now)), 150);
check("unknown stock is 0", currentDaysOnHand(profile.productLines[1], stockContext(profile, { inventoryUnknown: ["v"] }, now)), 0);
check("no context: the stored figure (unchanged callers)", currentDaysOnHand(profile.productLines[0]), 60);
// Scorer low-inventory reason and the network simulation use the same figure.
const ev = { id: "e", title: "Port congestion in Vietnam delays cargo", url: "", source: "", region: "Asia Pacific", category: "Port", severity: 2, date: "2026-11-20" };
const scored = scoreEventsForProfile([ev], { ...profile, tradeLanes: [], painPoints: [], primaryMarkets: [] }, [], serverCtx)[0];
// Only the first reason is displayed, so check the boost itself: the raw
// figures (60 / 40) aren't under 15 days, today's (Valves 10) are.
const rawScored = scoreEventsForProfile([ev], { ...profile, tradeLanes: [], painPoints: [], primaryMarkets: [] }, [])[0];
check("scorer low-inventory boost uses current days (+10 only with today's figures)", scored.relevanceScore - rawScored.relevanceScore, 10);
const sim = simulateDisruptionRisk({ profile, graph: buildGraph(profile), hasDisruptionByRegion: {}, trials: 10, stock: serverCtx });
check("simulation buffer = current days - reorder point", sim.map(p => p.currentBufferDays), [18 - 20, 10 - 15, 200 - 20]);

if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all passed");
