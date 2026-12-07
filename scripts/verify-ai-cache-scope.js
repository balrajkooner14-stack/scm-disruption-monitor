// Per-user AI caches (v5.3). lib/gemini.ts caches answers and dedups in-flight
// calls by cacheKey; every AI route wraps its key in userCacheKey(userId, ...)
// (lib/aiCacheKeys.ts) so one account can never be served another's answer.
// No network: the model call is stubbed to answer from the prompt.
require("./verify-alias");
const fs = require("fs");
const path = require("path");
const gemini = require("../.verify/gemini.js");
const { userCacheKey, contentHash } = require("../.verify/aiCacheKeys.js");

let failed = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label} -> got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

(async () => {
  let modelCalls = 0;
  gemini.__setModelCallerForVerify(async (_ai, _model, prompt) => {
    modelCalls++;
    await new Promise(r => setTimeout(r, 20));
    return { result: `answer for ${prompt}`, sources: [] };
  });

  // Two accounts whose profiles share a supplier id and look at the same event:
  // the cost-estimate key used to be identical for both.
  const url = "https://www.freightwaves.com/news/same-story";
  const base = `cost-s1-${contentHash(url)}`;
  const ask = (userId, profile) =>
    gemini.callGeminiWithRetry({ cacheKey: userCacheKey(userId, base), cacheDurationMs: 60000, prompt: profile });

  console.log("-- two users, same base key, different profiles --");
  const a1 = await ask("user-a", "profile A (Taiwan supplier)");
  const b1 = await ask("user-b", "profile B (Mexico supplier)");
  check("A gets A's answer", a1.result, "answer for profile A (Taiwan supplier)");
  check("B gets B's answer, not A's cached one", b1.result, "answer for profile B (Mexico supplier)");
  check("two model calls", modelCalls, 2);
  const a2 = await ask("user-a", "profile A (Taiwan supplier)");
  check("A again is a cache hit with A's answer", [a2.fromCache, a2.result], [true, "answer for profile A (Taiwan supplier)"]);
  check("still two model calls", modelCalls, 2);

  console.log("-- concurrent identical requests from two users don't join --");
  const base2 = "advisor-same";
  const [a3, b3] = await Promise.all([
    gemini.callGeminiWithRetry({ cacheKey: userCacheKey("user-a", base2), cacheDurationMs: 60000, prompt: "A now" }),
    gemini.callGeminiWithRetry({ cacheKey: userCacheKey("user-b", base2), cacheDurationMs: 60000, prompt: "B now" }),
  ]);
  check("each gets their own", [a3.result, b3.result], ["answer for A now", "answer for B now"]);
  check("two more model calls", modelCalls, 4);
  gemini.__setModelCallerForVerify(null);

  console.log("-- keys and hashes --");
  check("userCacheKey shape", userCacheKey("u1", "k"), "u:u1:k");
  check("contentHash is 16 hex chars", /^[0-9a-f]{16}$/.test(contentHash("x")), true);
  const prefix = "a".repeat(50);
  check("same 50-char prefix, different data -> different hash", contentHash(prefix + "1") !== contentHash(prefix + "2"), true);
  check("hash is stable", contentHash("same"), contentHash("same"));

  console.log("-- every Gemini call in app/api uses a per-user key --");
  const apiDir = path.join(__dirname, "..", "app", "api");
  for (const route of fs.readdirSync(apiDir)) {
    const file = path.join(apiDir, route, "route.ts");
    if (!fs.existsSync(file)) continue;
    const src = fs.readFileSync(file, "utf8");
    if (!src.includes("callGeminiWithRetry(")) continue;
    const scoped = /userCacheKey\(\s*gate\.userId\s*,/.test(src);
    const rawKey = /cacheKey:\s*`/.test(src) || /const cacheKey\s*=\s*(?![\s]|userCacheKey)/.test(src);
    check(`${route}: cacheKey built with userCacheKey(gate.userId, ...)`, scoped && !rawKey, true);
  }

  if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
  console.log("all passed");
})().catch(e => { console.error(e); process.exit(1); });
