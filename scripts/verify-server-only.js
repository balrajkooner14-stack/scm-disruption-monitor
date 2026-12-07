// The service-role Supabase client (lib/supabase-admin.ts) must never reach a
// browser bundle. "server-only" makes a client import fail the build; this
// check also pins who may import it, so a new importer is a deliberate choice.
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const ALLOWED = ["lib/aiGuard.ts"];

let failed = 0;
function check(label, ok, detail = "") {
  if (!ok) failed++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` -> ${detail}` : ""}`);
}

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|jsx)$/.test(name)) out.push(full);
  }
  return out;
}

const files = ["app", "components", "hooks", "lib"].flatMap(d => walk(path.join(root, d)));
files.push(path.join(root, "middleware.ts"));
const importers = files
  .filter(f => /from\s+["'](@\/lib\/|\.{1,2}\/(.*\/)?)supabase-admin["']|require\(["'].*supabase-admin["']\)/.test(fs.readFileSync(f, "utf8")))
  .map(f => path.relative(root, f));

check("only allowlisted files import supabase-admin", importers.every(f => ALLOWED.includes(f)), JSON.stringify(importers));
check("no importer is a client component", importers.every(f => !/^\s*["']use client["']/.test(fs.readFileSync(path.join(root, f), "utf8"))));

const adminPath = path.join(root, "lib/supabase-admin.ts");
const admin = fs.existsSync(adminPath) ? fs.readFileSync(adminPath, "utf8") : "";
check("lib/supabase-admin.ts exists", admin.length > 0);
check("first import is server-only", /^(\s*\/\/.*\n)*\s*import\s+["']server-only["']/.test(admin));
check("no session persistence", /persistSession:\s*false/.test(admin));
check("reads the service role key from env, not a literal", /process\.env\.SUPABASE_SERVICE_ROLE_KEY/.test(admin) && !/eyJ[A-Za-z0-9_-]{20,}/.test(admin));

if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all passed");
