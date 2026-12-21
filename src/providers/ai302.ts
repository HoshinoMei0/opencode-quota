import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "ai302",
  title: "302.AI",
  category: "balance",
  aliases: ["302", "302ai"],
  endpoint: "https://api.302.ai/dashboard/balance",
  auth: { type: "bearer", env: ["AI302_API_KEY"], opencodeProviders: ["302ai", "ai302"] },
  fields: {
    balance: "data.balance",
  },
  currency: "$",
})
