import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "api2d",
  title: "API2D",
  category: "balance",
  endpoint: "https://oa.api2d.net/dashboard/billing/credit_grants",
  auth: { type: "bearer", env: ["API2D_API_KEY"], opencodeProviders: ["api2d"] },
  fields: {
    balance: "total_available",
  },
  currency: "P",
})
