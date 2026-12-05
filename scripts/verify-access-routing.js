// Invite-only access rules (lib/accessRouting.ts, used by middleware.ts) and
// the flags that drive them.
const { accessRedirect, isAlwaysOpen, needsProfileLookup } = require("../.verify/accessRouting.js");
const flags = require("../.verify/featureFlags.js");
const { AUTH } = require("../.verify/authProviders.js");

let failed = 0;
function check(label, actual, expected) {
  const ok = actual === expected;
  if (!ok) failed++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label} -> got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

const base = { search: "", signedIn: false, demo: false, publicSignup: false, guestMode: false };
const go = (o) => accessRedirect({ ...base, ...o });

console.log("-- flags (invite-only defaults) --");
check("PUBLIC_SIGNUP", flags.PUBLIC_SIGNUP, false);
check("GUEST_MODE", flags.GUEST_MODE, false);
check("AUTH.emailCode", AUTH.emailCode, false);

console.log("-- signed out: app pages go to /login with next= --");
check("/", go({ pathname: "/" }), "/login");
check("/onboarding", go({ pathname: "/onboarding" }), "/login?next=%2Fonboarding");
check("/profile?step=3", go({ pathname: "/profile", search: "?step=3" }), "/login?next=%2Fprofile%3Fstep%3D3");
check("/scenarios", go({ pathname: "/scenarios" }), "/login?next=%2Fscenarios");
check("/about", go({ pathname: "/about" }), "/login?next=%2Fabout");
check("GUEST_MODE on lets / through", go({ pathname: "/", guestMode: true }), null);

console.log("-- always reachable --");
for (const p of ["/login", "/auth/callback", "/auth/confirm", "/auth/set-password", "/auth/error", "/reset-password", "/terms", "/privacy", "/api/advisor", "/robots.txt"]) {
  check(`${p} signed out`, go({ pathname: p }), null);
}
check("isAlwaysOpen(/api/chat)", isAlwaysOpen("/api/chat"), true);
check("isAlwaysOpen(/authx) is not /auth/*", isAlwaysOpen("/authx"), false);

console.log("-- /signup --");
check("PUBLIC_SIGNUP off -> /login", go({ pathname: "/signup" }), "/login");
check("PUBLIC_SIGNUP off keeps next=", go({ pathname: "/signup", search: "?next=%2Fprofile" }), "/login?next=%2Fprofile");
check("PUBLIC_SIGNUP on, signed out -> stays", go({ pathname: "/signup", publicSignup: true }), null);

console.log("-- signed in --");
check("/ with profile -> dashboard", go({ pathname: "/", signedIn: true, hasProfile: true }), null);
check("/ without profile -> /onboarding", go({ pathname: "/", signedIn: true, hasProfile: false }), "/onboarding");
check("/ without profile in sample mode -> stays", go({ pathname: "/", signedIn: true, hasProfile: false, demo: true }), null);
check("/ profile lookup failed -> stays", go({ pathname: "/", signedIn: true }), null);
check("/onboarding with profile -> stays", go({ pathname: "/onboarding", signedIn: true, hasProfile: true }), null);
check("/login with profile -> /", go({ pathname: "/login", signedIn: true, hasProfile: true }), "/");
check("/login without profile -> /onboarding", go({ pathname: "/login", signedIn: true, hasProfile: false }), "/onboarding");
check("/login?next=/scenarios -> /scenarios", go({ pathname: "/login", search: "?next=%2Fscenarios", signedIn: true, hasProfile: true }), "/scenarios");
check("/login?next=//evil.com ignored", go({ pathname: "/login", search: "?next=%2F%2Fevil.com", signedIn: true, hasProfile: true }), "/");
check("/login?next=/login ignored (no loop)", go({ pathname: "/login", search: "?next=%2Flogin", signedIn: true, hasProfile: true }), "/");

console.log("-- profile lookup only when it matters --");
check("signed in /", needsProfileLookup("/", true), true);
check("signed in /scenarios", needsProfileLookup("/scenarios", true), false);
check("signed out /", needsProfileLookup("/", false), false);

console.log("-- siteUrl: env-based, no hard-coded host --");
const { siteUrl } = require("../.verify/siteUrl.js");
const saved = { a: process.env.NEXT_PUBLIC_SITE_URL, b: process.env.VERCEL_PROJECT_PRODUCTION_URL };
process.env.NEXT_PUBLIC_SITE_URL = "https://app.example.com/";
check("NEXT_PUBLIC_SITE_URL wins, trailing slash dropped", siteUrl(), "https://app.example.com");
delete process.env.NEXT_PUBLIC_SITE_URL;
process.env.VERCEL_PROJECT_PRODUCTION_URL = "proj.example.app";
check("server fallback: VERCEL_PROJECT_PRODUCTION_URL", siteUrl(), "https://proj.example.app");
delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
check("nothing set on the server -> empty", siteUrl(), "");
if (saved.a !== undefined) process.env.NEXT_PUBLIC_SITE_URL = saved.a;
if (saved.b !== undefined) process.env.VERCEL_PROJECT_PRODUCTION_URL = saved.b;

if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all passed");
