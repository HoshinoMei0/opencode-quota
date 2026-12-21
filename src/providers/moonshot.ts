import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "moonshot",
  title: "Kimi Open Platform",
  category: "balance",
  aliases: ["kimi"],
  endpoint: "https://api.moonshot.cn/v1/users/me/balance",
  auth: { type: "bearer", env: ["MOONSHOT_API_KEY", "KIMI_API_KEY"], opencodeProviders: ["moonshot", "kimi"] },
  fields: {
    balance: "data.available_balance",
  },
  currency: "¥",
})
