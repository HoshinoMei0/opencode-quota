import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "deepseek",
  title: "DeepSeek",
  category: "balance",
  description: "DeepSeek pay-as-you-go balance; change currency to $ for USD accounts",
  endpoint: "https://api.deepseek.com/user/balance",
  auth: { type: "bearer", env: ["DEEPSEEK_API_KEY"], opencodeProviders: ["deepseek"] },
  fields: {
    balance: "balance_infos[0].total_balance",
  },
  currency: "¥",
})
