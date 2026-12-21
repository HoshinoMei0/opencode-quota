import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "stepfun-intl",
  title: "StepFun (Intl)",
  category: "balance",
  endpoint: "https://api.stepfun.ai/v1/accounts",
  auth: { type: "bearer", env: ["STEPFUN_API_KEY"], opencodeProviders: ["stepfun-intl", "stepfun"] },
  fields: {
    balance: "balance",
  },
  currency: "$",
})
