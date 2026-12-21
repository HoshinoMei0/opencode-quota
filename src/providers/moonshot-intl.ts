import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "moonshot-intl",
  title: "Kimi Open Platform (Intl)",
  category: "balance",
  endpoint: "https://api.moonshot.ai/v1/users/me/balance",
  auth: { type: "bearer", env: ["MOONSHOT_API_KEY", "KIMI_API_KEY"], opencodeProviders: ["moonshot-intl", "moonshot"] },
  fields: {
    balance: "data.available_balance",
  },
  currency: "$",
})
