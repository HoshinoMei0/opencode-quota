import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "kimi-code-intl",
  title: "Kimi Code (Intl)",
  category: "quota",
  endpoint: "https://api.kimi.ai/coding/v1/usages",
  headers: { "User-Agent": "KimiCLI/1.6" },
  auth: {
    type: "bearer",
    env: ["KIMI_API_KEY"],
    opencodeProviders: ["kimi", "kimi-code-intl", "kimi-code"],
  },
  fields: {
    used5h: [
      { remaining: "limits[0].detail.remaining", total: "limits[0].detail.limit" },
      { path: "usages.limit_5h.used_ratio", scale: 100 },
    ],
    used7d: [
      { remaining: "usage.remaining", total: "usage.limit" },
      { path: "usages.limit_7d.used_ratio", scale: 100 },
    ],
    usedMonth: { path: "usages.limit_month_total.used_ratio", scale: 100 },
    resets5h: ["limits[0].detail.resetTime", "usages.limit_5h.reset_time"],
    resets7d: ["usage.resetTime", "usages.limit_7d.reset_time"],
    periodEnd: "usages.limit_month_total.reset_time",
  },
})
