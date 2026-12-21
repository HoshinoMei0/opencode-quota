import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "siliconflow-intl",
  title: "SiliconFlow (Intl)",
  category: "balance",
  endpoint: "https://api.siliconflow.com/v1/user/info",
  auth: { type: "bearer", env: ["SILICONFLOW_API_KEY"], opencodeProviders: ["siliconflow-intl", "siliconflow"] },
  fields: {
    plan: "data.name",
    balance: "data.totalBalance",
  },
  currency: "$",
})
