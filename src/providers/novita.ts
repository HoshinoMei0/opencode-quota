import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "novita",
  title: "Novita AI",
  category: "balance",
  endpoint: "https://api.novita.ai/openapi/v1/billing/balance/detail",
  auth: { type: "bearer", env: ["NOVITA_API_KEY"], opencodeProviders: ["novita"] },
  fields: {
    balance: "availableBalance",
  },
  balanceScale: 10000,
  currency: "$",
})
