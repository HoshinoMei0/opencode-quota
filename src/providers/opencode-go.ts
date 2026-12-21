import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "opencode-go",
  title: "OpenCode Go",
  category: "quota",
  endpoint: "https://opencode.ai/inference/go/v1/usage",
  auth: {
    type: "bearer",
    env: ["OPENCODE_API_KEY", "OPENCODE_GO_API_KEY"],
    opencodeProviders: ["opencode-go", "opencode"],
  },
  fields: {
    used5h: "usage.rolling.percent",
    used7d: "usage.weekly.percent",
    usedMonth: "usage.monthly.percent",
    resets5h: "usage.rolling.resetsAt",
    resets7d: "usage.weekly.resetsAt",
    periodEnd: "usage.monthly.resetsAt",
  },
})
