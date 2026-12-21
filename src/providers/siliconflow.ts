import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "siliconflow",
  title: "SiliconFlow (CN)",
  category: "balance",
  description: "Legacy CN endpoint; may be unavailable after upstream retirement",
  endpoint: "https://api.siliconflow.cn/v1/user/info",
  auth: { type: "bearer", env: ["SILICONFLOW_API_KEY"], opencodeProviders: ["siliconflow"] },
  fields: {
    plan: "data.name",
    balance: "data.totalBalance",
  },
  currency: "¥",
})
