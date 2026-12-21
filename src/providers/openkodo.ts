import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "openkodo",
  title: "OpenKodo",
  category: "quota",
  endpoint: "https://api.openkodo.ai/api/plugin/usage",
  auth: { type: "bearer", env: ["OPENKODO_API_KEY"], opencodeProviders: ["openkodo"] },
  fields: {
    plan: "plan",
    used5h: ["window_5h_used_pct", { used: "cost_5h_micros", limit: "credits_per_5h_micros" }],
    used7d: ["window_7d_used_pct", { used: "cost_7d_micros", limit: "credits_per_week_micros" }],
    usedMonth: ["plan_used_pct", { remaining: "credits_remaining_micros", total: "credits_included_micros" }],
    resets5h: "resets_5h_at",
    resets7d: "resets_7d_at",
    periodEnd: "period_end",
    balance: "credits_remaining_micros",
  },
  balanceScale: 1_000_000,
  currency: "$",
})
