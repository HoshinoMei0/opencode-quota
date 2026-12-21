import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "openrouter",
  title: "OpenRouter",
  category: "balance",
  endpoint: "https://openrouter.ai/api/v1/key",
  auth: { type: "bearer", env: ["OPENROUTER_API_KEY"], opencodeProviders: ["openrouter"] },
  fields: {
    plan: "data.label",
    usedMonth: { used: "data.usage", limit: "data.limit" },
    balance: "data.limit_remaining",
  },
  currency: "$",
})
