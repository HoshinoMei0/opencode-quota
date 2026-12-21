import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "stepfun",
  title: "StepFun",
  category: "balance",
  endpoint: "https://api.stepfun.com/v1/accounts",
  auth: { type: "bearer", env: ["STEPFUN_API_KEY"], opencodeProviders: ["stepfun"] },
  fields: {
    balance: "balance",
  },
  currency: "¥",
})
