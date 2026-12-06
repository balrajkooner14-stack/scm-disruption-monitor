import { createHash } from "crypto"

// Gemini cache keys (v5.3). lib/gemini.ts caches answers and joins identical
// in-flight calls by key, per serverless instance. Every AI route's answer
// depends on what that user sent (their profile, their file, their headlines),
// so every key is scoped to the signed-in user: one account can never be
// served another account's cached or in-flight answer.
// scripts/verify-ai-cache-scope.js checks every route in app/api uses this.

export function userCacheKey(userId: string, key: string): string {
  return `u:${userId}:${key}`
}

// Short, stable fingerprint of long inputs (a whole uploaded file, a full
// URL) so a key never depends on a truncated prefix two inputs can share.
export function contentHash(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 16)
}
