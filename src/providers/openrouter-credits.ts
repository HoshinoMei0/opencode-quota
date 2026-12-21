import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "openrouter-credits",
  title: "OpenRouter (Credits)",
  category: "balance",
  endpoint: "https://openrouter.ai/api/v1/credits",
  auth: { type: "bearer", env: ["OPENROUTER_API_KEY"], opencodeProviders: ["openrouter"] },
  fields: {
    balance: { subtract: "data.total_credits", minus: "data.total_usage" },
  },
  currency: "$",
})
