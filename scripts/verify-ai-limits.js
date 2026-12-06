// AI limits (lib/aiLimits.ts), the usage hooks in lib/gemini.ts (only real
// model calls count; cache hits and in-flight joins are free) and the client
// reading of 401/429 (lib/aiRest.ts). No network: the model call is stubbed.
require("./verify-alias");
const L = require("../.verify/aiLimits.js");
const { readAiRest, aiRestMessage } = require("../.verify/aiRest.js");
const gemini = require("../.verify/gemini.js");

let failed = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label} -> got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

(async () => {
  console.log("-- configured limits --");
  check("AI_LIMITS", L.AI_LIMITS, { perUserPerHour: 60, perUserPerDay: 300, globalPerDay: 1500 });

  const limits = { perUserPerHour: 2, perUserPerDay: 3, globalPerDay: 5 };
  const noon = Date.UTC(2026, 11, 5, 12, 0, 0);

  console.log("-- decideLimit --");
  check("under every limit", L.decideLimit({ userCallTimesMs: [noon - 1000], userDayCount: 1, globalDayCount: 1 }, limits, noon), { ok: true });
  check("hour limit, retry when oldest ages out",
    L.decideLimit({ userCallTimesMs: [noon - 50 * 60000, noon - 10 * 60000], userDayCount: 2, globalDayCount: 2 }, limits, noon),
    { ok: false, scope: "hour", retryAfterSeconds: 600 });
  check("calls older than an hour don't count",
    L.decideLimit({ userCallTimesMs: [noon - 61 * 60000, noon - 10 * 60000], userDayCount: 2, globalDayCount: 2 }, limits, noon), { ok: true });
  check("day limit -> until next UTC midnight",
    L.decideLimit({ userCallTimesMs: [], userDayCount: 3, globalDayCount: 3 }, limits, noon),
    { ok: false, scope: "day", retryAfterSeconds: 12 * 3600 });
  check("global cap wins over per-user",
    L.decideLimit({ userCallTimesMs: [], userDayCount: 0, globalDayCount: 5 }, limits, noon),
    { ok: false, scope: "global", retryAfterSeconds: 12 * 3600 });

  console.log("-- memory store --");
  const mem = L.createMemoryUsageStore();
  check("A call 1", mem.reserve("A", limits, noon).ok, true);
  check("A call 2", mem.reserve("A", limits, noon + 1000).ok, true);
  check("A call 3 -> hour limit", mem.reserve("A", limits, noon + 2000).ok, false);
  check("denied call not recorded", mem.count("A"), 2);
  check("B unaffected", mem.reserve("B", limits, noon + 3000).ok, true);
  check("global counts both users", mem.count(), 3);

  console.log("-- gemini: only real model calls are counted --");
  let modelCalls = 0;
  gemini.__setModelCallerForVerify(async () => {
    modelCalls++;
    await new Promise(r => setTimeout(r, 20));
    return { result: `answer ${modelCalls}`, sources: [] };
  });
  const store = L.createMemoryUsageStore();
  const outcomes = [];
  const usage = {
    reserve: async () => {
      const r = store.reserve("U", limits);
      if (!r.ok) throw new L.AiLimitError(r);
    },
    log: o => outcomes.push(o),
  };
  const call = (key, extra = {}) =>
    gemini.callGeminiWithRetry({ cacheKey: key, cacheDurationMs: 60000, prompt: "p", usage, ...extra });

  const first = await call("k1");
  const second = await call("k1");
  check("first is a model call", first.fromCache, false);
  check("second is a cache hit", second.fromCache, true);
  check("model calls after a repeat", modelCalls, 1);
  check("usage counted once", store.count("U"), 1);

  const [c1, c2] = await Promise.all([call("k2"), call("k2")]);
  check("concurrent identical requests share one call", modelCalls, 2);
  check("...and one reservation", store.count("U"), 2);
  check("...both get the answer", c1.result === c2.result, true);

  let limitedErr = null;
  try { await call("k3"); } catch (e) { limitedErr = e; }
  check("past the hourly limit -> AiLimitError", L.isAiLimitError(limitedErr), true);
  check("...scope", limitedErr && limitedErr.scope, "hour");
  check("...no model call made", modelCalls, 2);
  const stillCached = await call("k1");
  check("cache hit still served past the limit", stillCached.result, "answer 1");

  // Stale entry: fresh window 1 ms, stale window 60 s.
  gemini.__setModelCallerForVerify(null);
  gemini.__setModelCallerForVerify(async () => ({ result: "s", sources: [] }));
  const store2 = L.createMemoryUsageStore();
  let allow = true;
  const usage2 = {
    reserve: async () => { if (!allow) throw new L.AiLimitError({ scope: "hour", retryAfterSeconds: 60 }); store2.reserve("V", L.AI_LIMITS); },
    log: o => outcomes.push(o),
  };
  await gemini.callGeminiWithRetry({ cacheKey: "stale1", cacheDurationMs: 1, staleCacheDurationMs: 60000, prompt: "p", usage: usage2 });
  await new Promise(r => setTimeout(r, 5));
  allow = false;
  const stale = await gemini.callGeminiWithRetry({ cacheKey: "stale1", cacheDurationMs: 1, staleCacheDurationMs: 60000, prompt: "p", usage: usage2 });
  check("limited with a stale entry -> stale result served", [stale.result, stale.isStale], ["s", true]);
  check("outcome log", outcomes, ["model_call", "cache_hit", "model_call", "joined_in_flight", "limited", "cache_hit", "model_call", "stale_cache"]);
  gemini.__setModelCallerForVerify(null);

  console.log("-- reserveWithFallback (service-role RPC, memory fallback) --");
  {
    const lim = L.AI_LIMITS;
    const mk = (respond) => {
      const calls = [];
      const rpc = async (fn, args) => { calls.push([fn, args]); return respond(); };
      return { calls, rpc };
    };
    const reasons = [];
    const opts = (rpc, memory) => ({ rpc, userId: "user-a", route: "advisor", limits: lim, memory, onFallback: r => reasons.push(r) });

    const okRpc = mk(() => ({ data: { ok: true, user_hour: 1 }, error: null }));
    const mem1 = L.createMemoryUsageStore();
    const r1 = await L.reserveWithFallback(opts(okRpc.rpc, mem1));
    check("rpc ok -> supabase store", [r1.result, r1.store], [{ ok: true }, "supabase"]);
    check("rpc called with the 5 args", okRpc.calls, [["ai_usage_reserve", { p_user_id: "user-a", p_route: "advisor", p_per_hour: 60, p_per_day: 300, p_global_per_day: 1500 }]]);
    check("memory untouched", mem1.count(), 0);

    const hourRpc = mk(() => ({ data: { ok: false, scope: "hour", retry_after: 90 }, error: null }));
    const r2 = await L.reserveWithFallback(opts(hourRpc.rpc, L.createMemoryUsageStore()));
    check("rpc limit -> AiLimit result", [r2.result, r2.store], [{ ok: false, scope: "hour", retryAfterSeconds: 90 }, "supabase"]);

    const missing = "Could not find the function public.ai_usage_reserve(p_global_per_day, p_per_day, p_per_hour, p_route, p_user_id) in the schema cache";
    const goneRpc = mk(() => ({ data: null, error: { message: missing } }));
    const mem3 = L.createMemoryUsageStore();
    reasons.length = 0;
    const r3 = await L.reserveWithFallback(opts(goneRpc.rpc, mem3));
    check("function not there yet -> memory", [r3.result, r3.store], [{ ok: true }, "memory"]);
    check("...reason passed on", reasons, [missing]);
    check("...counted in memory", mem3.count("user-a"), 1);

    const throwRpc = async () => { throw new Error("network down"); };
    const r3b = await L.reserveWithFallback(opts(throwRpc, L.createMemoryUsageStore()));
    check("rpc throws -> memory", r3b.store, "memory");

    reasons.length = 0;
    const r4 = await L.reserveWithFallback(opts(null, L.createMemoryUsageStore()));
    check("no admin client -> memory", r4.store, "memory");
    check("...reason names the key", /SUPABASE_SERVICE_ROLE_KEY/.test(reasons[0] || ""), true);

    const authRpc = mk(() => ({ data: { ok: false, scope: "auth" }, error: null }));
    const r5 = await L.reserveWithFallback(opts(authRpc.rpc, L.createMemoryUsageStore()));
    check("unparseable result -> memory", r5.store, "memory");

    check("parseReserveRpc(global)", L.parseReserveRpc({ ok: false, scope: "global", retry_after: 3600.2 }), { ok: false, scope: "global", retryAfterSeconds: 3601 });
    check("parseReserveRpc(null)", L.parseReserveRpc(null), null);
  }

  console.log("-- 401/429 bodies and the client's calm message --");
  check("signed-out body", L.SIGNED_OUT_BODY.code, "ai_signed_out");
  check("hour limit body", L.limitBody("hour", 600), { error: "You've reached the AI limit for now. Try again in 10 minutes.", code: "ai_rate_limited", retryAfterSeconds: 600 });
  check("global body", L.limitBody("global", 3600).error, "AI features are paused until tomorrow.");
  const r429 = new Response(JSON.stringify(L.limitBody("hour", 600)), { status: 429, headers: { "Retry-After": "600" } });
  const rest429 = await readAiRest(r429);
  check("readAiRest(429)", rest429, { code: "ai_rate_limited", retryAfterSeconds: 600 });
  check("message", aiRestMessage(rest429), "AI insights are resting. Try again in 10 minutes.");
  check("1 minute is singular", aiRestMessage({ code: "ai_rate_limited", retryAfterSeconds: 30 }), "AI insights are resting. Try again in 1 minute.");
  check("paused message", aiRestMessage({ code: "ai_paused", retryAfterSeconds: 3600 }), "AI insights are resting until tomorrow.");
  const rest401 = await readAiRest(new Response(JSON.stringify(L.SIGNED_OUT_BODY), { status: 401 }));
  check("readAiRest(401)", rest401 && rest401.code, "ai_signed_out");
  check("readAiRest(200) -> null", await readAiRest(new Response("{}", { status: 200 })), null);
  check("readAiRest(500) -> null", await readAiRest(new Response("{}", { status: 500 })), null);

  if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
  console.log("all passed");
})().catch(e => { console.error(e); process.exit(1); });
