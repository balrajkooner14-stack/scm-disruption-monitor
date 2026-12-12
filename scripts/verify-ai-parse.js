// How the AI routes read model output (lib/aiParse.ts), and the model setting in
// lib/gemini.ts. No network. The fixtures in scripts/fixtures/ai-responses/<model>/
// are real responses captured from that model on Dec 12, 2026, using each route's own
// output-format instructions with a small sample company as context.
require("./verify-alias");
const fs = require("fs");
const path = require("path");
const P = require("../.verify/aiParse.js");
const gemini = require("../.verify/gemini.js");

let failed = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label} -> got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}
const throws = fn => { try { fn(); return false } catch { return true } };
const FIXTURE_ROOT = path.join(__dirname, "fixtures/ai-responses");
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
let fixtureModel = MODELS[0];
const fixture = name => fs.readFileSync(path.join(FIXTURE_ROOT, fixtureModel, `${name}.txt`), "utf8");
const hasKeys = (obj, keys) => keys.every(k => obj[k] !== undefined && obj[k] !== null);

(async () => {
  console.log("-- model setting (lib/gemini.ts) --");
  check("FAST defaults to gemini-3.5-flash-lite (GEMINI_MODEL still a fallback)", gemini.GEMINI_MODEL_FAST,
    process.env.GEMINI_MODEL_FAST?.trim() || process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite");
  check("SMART defaults to gemini-3.8-flash", gemini.GEMINI_MODEL_SMART, process.env.GEMINI_MODEL_SMART?.trim() || "gemini-3.8-flash");
  check("geminiModel picks the tier", [gemini.geminiModel("fast"), gemini.geminiModel("smart")], [gemini.GEMINI_MODEL_FAST, gemini.GEMINI_MODEL_SMART]);
  check("analysis temperature is 0.2 or lower", gemini.ANALYSIS_TEMPERATURE <= 0.2, true);
  check("3.5 Flash-Lite thinking: MINIMAL (thinkingBudget 0 is a 400 there)", gemini.geminiThinkingConfig("gemini-3.5-flash-lite"), { thinkingLevel: "MINIMAL" });
  check("3.5 Flash thinking: MINIMAL", gemini.geminiThinkingConfig("gemini-3.5-flash"), { thinkingLevel: "MINIMAL" });
  check("3.8 Flash thinking: LOW (MINIMAL is a 400 there)", gemini.geminiThinkingConfig("gemini-3.8-flash"), { thinkingLevel: "LOW" });
  check("3.7 Flash thinking: LOW (MINIMAL is a 400 there)", gemini.geminiThinkingConfig("gemini-3.7-flash"), { thinkingLevel: "LOW" });
  check("Gemini 2.x thinking: budget 0", gemini.geminiThinkingConfig("gemini-2.5-flash"), { thinkingBudget: 0 });
  check("customer-safe message names no provider or key", /gemini|google|key/i.test(gemini.AI_UNAVAILABLE_MESSAGE), false);

  console.log("-- callGeminiWithRetry passes model, search and schema to the model call --");
  let seen = null;
  gemini.__setModelCallerForVerify(async (_ai, model, _prompt, _retries, _key, search, schema, temperature) => {
    seen = { model, search, schema: schema ? schema.type : null, temperature };
    return { result: "[]", sources: [] };
  });
  const logged = [];
  const usage = { reserve: async () => {}, log: (outcome, model) => logged.push(`${outcome} ${model}`) };
  await gemini.callGeminiWithRetry({ tier: "smart", cacheKey: "parse-1", cacheDurationMs: 1, prompt: "p", responseSchema: { type: "ARRAY" }, usage });
  check("schema call on SMART", seen, { model: gemini.GEMINI_MODEL_SMART, search: false, schema: "ARRAY", temperature: gemini.ANALYSIS_TEMPERATURE });
  await gemini.callGeminiWithRetry({ tier: "fast", cacheKey: "parse-2", cacheDurationMs: 1, prompt: "p", enableGoogleSearch: true, usage });
  check("search call on FAST", seen, { model: gemini.GEMINI_MODEL_FAST, search: true, schema: null, temperature: gemini.ANALYSIS_TEMPERATURE });
  check("the [AI] log hook gets the model", logged, [`model_call ${gemini.GEMINI_MODEL_SMART}`, `model_call ${gemini.GEMINI_MODEL_FAST}`]);
  gemini.__setModelCallerForVerify(null);

  for (fixtureModel of MODELS) {
    console.log(`-- real ${fixtureModel} responses --`);
    const advisor = P.parseModelJson(fixture("advisor"));
    check("advisor: array of recommendations", Array.isArray(advisor) && advisor.length > 0, true);
    check("advisor: every item has the card's fields",
      advisor.every(r => hasKeys(r, ["id", "priority", "title", "problem", "action", "impact", "timeframe", "confidenceLevel"])), true);
    check("advisor: priorities are known values", advisor.every(r => ["CRITICAL", "HIGH", "MEDIUM"].includes(r.priority)), true);

    const brief = P.parseModelJson(fixture("event-brief"));
    check("event brief: brief/impact/recommendation", hasKeys(brief, ["brief", "impact", "recommendation"]), true);
    check("event brief: impact is High/Medium/Low", ["High", "Medium", "Low"].includes(brief.impact), true);

    const cost = P.parseModelJson(fixture("cost-estimate"));
    check("cost estimate: numeric fields are numbers",
      ["revenueAtRiskLow", "revenueAtRiskHigh", "mitigationCost", "netRiskReduction", "estimatedDurationDays", "urgencyDays"]
        .every(k => typeof cost[k] === "number"), true);

    const bullets = P.parseBulletSummary(fixture("analyze"));
    check("analyze: 3 bullets", bullets.length, 3);
    check("analyze: bullet markers stripped", bullets.every(b => !/^[•\-*]/.test(b)), true);

    if (fs.existsSync(path.join(FIXTURE_ROOT, fixtureModel, "radar.txt"))) {
      // v5.4 radar shape (superseded by structural-risk.json; still a parseModelJson case).
      const radar = P.radarFindingsFromText(fixture("radar"));
      check("radar (v5.4 schema step): findings parse", Array.isArray(radar) && radar.length > 0, true);
      check("radar (v5.4 schema step): at most 4", radar.length <= 4, true);
    }

    // The grounded step-1 prompt must ask for notes, never JSON: asked for a raw JSON array,
    // gemini-3.5-flash-lite skipped Google Search in 11 of 15 runs (Dec 12, 2026).
    const radarSrc = fs.readFileSync(path.join(__dirname, "../app/api/structural-risk-radar/route.ts"), "utf8");
    const step1 = (radarSrc.match(/const prompt = `([\s\S]*?)`\n/) || [])[1] || "";
    check("radar step 1 prompt found", step1.length > 0, true);
    check("radar step 1 asks to search first", /Search before answering/.test(step1), true);
    check("radar step 1 does not ask for JSON", /\bJSON\b|raw JSON|backticks/i.test(step1), false);

    // ScenarioPlanner streams raw text and turns "1. TITLE" lines into headings. Same
    // regex as components/ScenarioPlanner.tsx HEADING_RE (kept in step by hand).
    const HEADING_RE = /^\d\.\s+[A-Z][A-Z0-9 ,/&()'-]+(\(.*\))?:?$/;
    const headings = fixture("scenario").split("\n").map(l => l.replace(/\*\*/g, "").replace(/^#+\s*/, "").trim()).filter(l => HEADING_RE.test(l));
    check("scenario: the 5 section headings, in order", headings.map(h => h.split(" ")[0]), ["1.", "2.", "3.", "4.", "5."]);
  }

  console.log("-- parseModelJson shapes --");
  check("bare JSON", P.parseModelJson('{"a":1}'), { a: 1 });
  check("```json fenced", P.parseModelJson('```json\n[{"a":1}]\n```'), [{ a: 1 }]);
  check("``` fenced, uppercase tag", P.parseModelJson('```JSON\n{"a":1}\n```'), { a: 1 });
  check("prose around an array", P.parseModelJson('Here are the findings:\n[{"a":1},{"b":2}]\nLet me know.'), [{ a: 1 }, { b: 2 }]);
  check("prose around an object", P.parseModelJson('Sure. {"brief":"x","impact":"Low"} Done.'), { brief: "x", impact: "Low" });
  check("array of objects stays an array", P.parseModelJson('Result: [{"a":{"b":1}}]'), [{ a: { b: 1 } }]);
  check("no JSON at all throws", throws(() => P.parseModelJson("As a supply chain risk analyst, the main exposures are **TSMC** and neon.")), true);

  console.log("-- radar findings --");
  // Real gemini-3.5-flash-lite behaviour: with search on it answered in markdown prose.
  check("markdown prose -> null (not 'no findings')", P.radarFindingsFromText("As a supply chain risk analyst, an evaluation of **Semiconductors** highlights:\n\n### 1. Foundry concentration\n* TSMC ~70%"), null);
  check("honest empty array -> []", P.radarFindingsFromText("[]"), []);
  check("model's own keys are dropped",
    P.radarFindingsFromText('[{"category":"Semis","structural_exposure":"TSMC","description":"x","source":"y"}]'), []);
  check("unknown riskType dropped, valid kept",
    P.radarFindingsFromText(JSON.stringify([
      { name: "A", riskType: "Weather", description: "d", relevanceToProfile: "r" },
      { name: "B", riskType: "Chokepoint", description: "d", relevanceToProfile: "r" },
    ])).map(f => f.name), ["B"]);
  check("capped at 4", P.validRadarFindings(Array(6).fill({ name: "A", riskType: "Chokepoint", description: "d", relevanceToProfile: "r" })).length, 4);

  console.log("-- bullet summary shapes --");
  check("• bullets", P.parseBulletSummary("• One thing\n• Two thing"), ["One thing", "Two thing"]);
  check("* and **bold**", P.parseBulletSummary("* **Port risk:** delays\n* Second"), ["Port risk: delays", "Second"]);
  check("numbered 1. and 2)", P.parseBulletSummary("1. First\n2) Second"), ["First", "Second"]);
  check("max 3", P.parseBulletSummary("- a\n- b\n- c\n- d").length, 3);
  check("no bullets -> first long sentences",
    P.parseBulletSummary("Port delays in Taiwan are rising sharply this week. Tariffs on boards add cost pressure too."),
    ["Port delays in Taiwan are rising sharply this week", "Tariffs on boards add cost pressure too"]);

  console.log("");
  if (failed) { console.log(`${failed} check(s) FAILED`); process.exit(1); }
  console.log("all checks passed");
})().catch(e => { console.error(e); process.exit(1); });
