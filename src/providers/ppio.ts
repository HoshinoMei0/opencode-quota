import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "ppio",
  title: "PPIO",
  category: "balance",
  endpoint: "https://api.ppio.com/openapi/v1/billing/balance/detail",
  auth: { type: "bearer", env: ["PPIO_API_KEY"], opencodeProviders: ["ppio"] },
  fields: {
    balance: "availableBalance",
  },
  balanceScale: 10000,
  currency: "¥",
})
