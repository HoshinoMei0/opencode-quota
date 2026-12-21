import { bench, describe } from "vitest"
import { parseFields } from "../../src/core/fields.ts"
import { parseJsonc } from "../../src/core/jsonc.ts"
import { resolveKey } from "../../src/core/keys.ts"
import { createBuiltinRegistry } from "../../src/providers/index.ts"

const openkodoPayload = {
  plan: "Pro",
  window_5h_used_pct: 40,
  window_7d_used_pct: 20,
  plan_used_pct: 10,
  resets_5h_at: "2026-12-31T00:00:00.000Z",
  resets_7d_at: "2027-01-07T00:00:00.000Z",
  period_end: "2027-01-20T00:00:00.000Z",
  credits_included_micros: 10_000_000,
  credits_remaining_micros: 7_500_000,
}

const openkodoFields = {
  plan: "plan",
  used5h: ["window_5h_used_pct", { used: "cost_5h_micros", limit: "credits_per_5h_micros" }],
  used7d: ["window_7d_used_pct", { used: "cost_7d_micros", limit: "credits_per_week_micros" }],
  usedMonth: ["plan_used_pct", { remaining: "credits_remaining_micros", total: "credits_included_micros" }],
  resets5h: "resets_5h_at",
  resets7d: "resets_7d_at",
  periodEnd: "period_end",
  balance: "credits_remaining_micros",
} as const

const jsoncText = `{
  // sample config
  "sources": [
    { "preset": "deepseek" },
    { "preset": "openrouter-credits" },
    {
      "title": "My Relay",
      "url": "https://example.com/api/usage",
      "auth": { "type": "bearer", "key": "{env:RELAY_API_KEY}" },
      "fields": { "balance": "data.balance" },
    },
  ],
}`

const registry = createBuiltinRegistry()
const opencode = {
  providers: { deepseek: { id: "deepseek", apiKey: "oc-key", baseURL: "https://api.deepseek.com" } },
  auth: {},
}

describe("parseFields", () => {
  bench("openkodo-like payload", () => {
    parseFields(openkodoPayload, openkodoFields as any, 1_000_000)
  })
})

describe("parseJsonc", () => {
  bench("plugin config with comments", () => {
    parseJsonc(jsoncText)
  })
})

describe("resolveKey", () => {
  const provider = registry.get("deepseek")!
  bench("opencode config fallback", () => {
    resolveKey({ auth: {}, provider, endpoint: provider.endpoint, opencode, env: {} })
  })
})

describe("ProviderRegistry", () => {
  bench("resolve by id/alias/title", () => {
    registry.resolve("deepseek")
    registry.resolve("zen")
    registry.resolve("GLM Coding Plan")
  })
})
