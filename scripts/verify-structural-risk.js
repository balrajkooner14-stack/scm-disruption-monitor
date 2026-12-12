// Structural risk section (v5.5): keyword first filter, the supplier check on
// "affects" lines, curated candidate judging, ordering, and the route's call count.
// Offline: the model's JSON is written by hand here. Real runs against the Northgate
// profile are recorded in the PR.
require("./verify-alias");
const fs = require("fs");
const path = require("path");
const SR = require("../.verify/structuralRisk.js");

let failures = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name} -> got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}

const northgate = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/profiles/northgate.json"), "utf8"));
const S = northgate.suppliers;
const line = (supplier, category, reason = "It supplies this input.") => ({ supplier, category, reason });

console.log("-- keyword first filter (Northgate) --");
const candidates = SR.relevantStructuralRisks(northgate);
check("only Nittobo matches by keyword ('PCB' token)", candidates.map(c => c.id), ["nitto-boseki-glass-fiber"]);

console.log("-- supplier check (checkAffects) --");
check("real supplier with its own category passes",
  SR.checkAffects([line("Saigon Polymer Works", "Plastic enclosures")], S),
  [line("Saigon Polymer Works", "Plastic enclosures")]);
check("plastic enclosures tied to the Mexico supplier is rejected",
  SR.checkAffects([line("Monterrey Wire & Harness", "Plastic enclosures")], S), null);
check("supplier not in the profile is rejected",
  SR.checkAffects([line("Foxconn", "PCB and contract assembly")], S), null);
check("category not in the profile is rejected",
  SR.checkAffects([line("Shenzhen Brightway Assembly", "Glass fiber cloth")], S), null);
check("one bad line rejects the whole item",
  SR.checkAffects([line("Saigon Polymer Works", "Plastic enclosures"), line("Monterrey Wire & Harness", "Plastic enclosures")], S), null);
check("empty affects is rejected", SR.checkAffects([], S), null);
check("missing affects is rejected", SR.checkAffects(undefined, S), null);
check("blank reason is rejected", SR.checkAffects([line("Saigon Polymer Works", "Plastic enclosures", "  ")], S), null);
check("case and spacing differences pass, profile spelling returned",
  SR.checkAffects([line("  saigon polymer   works", "PLASTIC ENCLOSURES")], S),
  [line("Saigon Polymer Works", "Plastic enclosures")]);
check("the same supplier twice is listed once",
  SR.checkAffects([line("Hanul Power Cells", "Lithium battery cells"), line("Hanul Power Cells", "Lithium battery cells", "Again.")], S).length, 1);

console.log("-- building the section --");
const nittobo = candidates[0];
const aiFinding = (overrides = {}) => ({
  name: "Resin feedstock concentration",
  riskType: "Single-Source Material",
  description: "Facts from the notes.",
  affects: [line("Saigon Polymer Works", "Plastic enclosures")],
  severity: "Watch",
  severityReason: "15% of spend.",
  ...overrides,
});

let r = SR.buildStructuralRiskItems(
  { curated: [{ id: nittobo.id, applies: false, affects: [], severity: "Watch", severityReason: "" }], findings: [] },
  candidates, S, true);
check("Nittobo judged not applicable is hidden", r.items.length, 0);
check("  counted as hidden", r.counts, { curatedKept: 0, curatedHidden: 1, aiKept: 0, aiDropped: 0 });

r = SR.buildStructuralRiskItems(
  { curated: [{ id: nittobo.id, applies: true, affects: [line("Shenzhen Brightway Assembly", "PCB substrate")], severity: "Critical", severityReason: "x" }], findings: [] },
  candidates, S, true);
check("curated 'applies' with a category the supplier doesn't have is hidden", r.items.length, 0);

r = SR.buildStructuralRiskItems(
  { curated: [{ id: nittobo.id, applies: true, affects: [], severity: "Critical", severityReason: "x" }], findings: [] },
  candidates, S, true);
check("curated 'applies' without naming a supplier is hidden", r.items.length, 0);

r = SR.buildStructuralRiskItems({ curated: [], findings: [] }, candidates, S, true);
check("curated candidate the model skipped is hidden", r.counts.curatedHidden, 1);

r = SR.buildStructuralRiskItems(
  { curated: [{ id: "not-a-candidate", applies: true, affects: [line("Saigon Polymer Works", "Plastic enclosures")], severity: "Critical", severityReason: "x" }], findings: [] },
  candidates, S, true);
check("model can't add a curated id that wasn't a candidate", r.items.length, 0);

r = SR.buildStructuralRiskItems(
  { curated: [{ id: nittobo.id, applies: true, affects: [line("Shenzhen Brightway Assembly", "PCB and contract assembly", "Its boards use this cloth.")], severity: "Elevated", severityReason: "25% of spend." }], findings: [] },
  candidates, S, true);
check("curated item naming a real supplier is kept as verified", r.items.map(i => [i.kind, i.key, i.severity]), [["verified", nittobo.id, "Elevated"]]);
check("  keeps its source and checked date", [r.items[0].sourceUrl, r.items[0].lastVerified], [nittobo.sourceUrl, nittobo.lastVerified]);
check("  severity is the model's relevance, not the curated global one", r.items[0].severity !== nittobo.severity, true);

r = SR.buildStructuralRiskItems(
  { curated: [], findings: [
    aiFinding({ name: "Wrong pairing", affects: [line("Monterrey Wire & Harness", "Plastic enclosures")] }),
    aiFinding(),
    aiFinding({ name: "No supplier", affects: [] }),
    aiFinding({ name: "Bad severity", severity: "High" }),
  ] },
  candidates, S, true);
check("AI findings: only the valid one survives", r.items.map(i => i.name), ["Resin feedstock concentration"]);
check("  dropped count (logged as a count only)", r.counts, { curatedKept: 0, curatedHidden: 1, aiKept: 1, aiDropped: 3 });

r = SR.buildStructuralRiskItems({ curated: [], findings: [aiFinding()] }, candidates, S, false);
check("no grounding sources -> no AI findings", r.items.length, 0);

r = SR.buildStructuralRiskItems(null, candidates, S, true);
check("unparseable model output -> nothing", r.items.length, 0);

r = SR.buildStructuralRiskItems(
  { curated: [{ id: nittobo.id, applies: true, affects: [line("Shenzhen Brightway Assembly", "PCB and contract assembly")], severity: "Watch", severityReason: "x" }],
    findings: [aiFinding({ name: "A watch" }), aiFinding({ name: "A critical", severity: "Critical" })] },
  candidates, S, true);
check("verified first, then AI-sourced, each by severity", r.items.map(i => `${i.kind}:${i.severity}`), ["verified:Watch", "ai:Critical", "ai:Watch"]);

r = SR.buildStructuralRiskItems({ curated: [], findings: Array.from({ length: 6 }, (_, i) => aiFinding({ name: `F${i}` })) }, candidates, S, true);
check("at most 4 AI findings", r.items.length, 4);

console.log("-- structuring prompt and schema --");
const prompt = SR.buildStructuringPrompt(northgate, candidates, "NOTES TEXT");
check("lists every supplier with country, category and share",
  S.every(s => prompt.includes(`- ${s.name} | ${s.country} | ${s.category} | ${s.sharePercent}% of spend`)), true);
check("lists products with their main supplier", prompt.includes("- Outdoor Control Box | main supplier: Saigon Polymer Works"), true);
check("includes each candidate by id", prompt.includes(`[${nittobo.id}]`), true);
check("includes the notes", prompt.includes("NOTES TEXT"), true);
check("asks for relevance severity, not global", /not by how important it is globally/.test(prompt), true);
check("without notes, asks for no findings", SR.buildStructuringPrompt(northgate, candidates, null).includes("Return an empty findings list"), true);
check("schema caps findings at 4", SR.STRUCTURAL_RISK_SCHEMA.properties.findings.maxItems, "4");
check("schema severity enum", SR.STRUCTURAL_RISK_SCHEMA.properties.findings.items.properties.severity.enum, ["Critical", "Elevated", "Watch"]);

const route = fs.readFileSync(path.join(__dirname, "../app/api/structural-risk-radar/route.ts"), "utf8");
console.log("-- real structuring output, both models (Northgate) --");
const pairs = new Set(S.map(s => `${s.name}|${s.category}`));
for (const model of ["gemini-3.5-flash-lite", "gemini-3.8-flash"]) {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/ai-responses", model, "structural-risk.json"), "utf8"));
  const built = SR.buildStructuralRiskItems(raw, candidates, S, true);
  check(`${model}: Nittobo hidden`, built.items.some(i => i.key === "nitto-boseki-glass-fiber"), false);
  check(`${model}: at least one AI finding survives the check`, built.counts.aiKept > 0, true);
  check(`${model}: every shown supplier/category pair is in the profile`,
    built.items.flatMap(i => i.affects).every(a => pairs.has(`${a.supplier}|${a.category}`)), true);
}

console.log("-- route: same two calls, no extra model calls --");
check("search step on FAST, structuring step on SMART", (route.match(/tier: "(fast|smart)"/g) || []), ['tier: "fast"', 'tier: "smart"']);
check("exactly two callGeminiWithRetry calls (search + structuring)", (route.match(/callGeminiWithRetry\(\{/g) || []).length, 2);
check("route runs the supplier check", /buildStructuralRiskItems\(/.test(route), true);
check("both calls cache 24h", (route.match(/cacheDurationMs: 24 \* 60 \* 60 \* 1000/g) || []).length, 2);

if (failures) { console.log(`\n${failures} structural risk check(s) FAILED`); process.exit(1); }
console.log("\nstructural risk checks passed");
