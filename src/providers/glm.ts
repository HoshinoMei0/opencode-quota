import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "glm",
  title: "GLM Coding Plan",
  category: "quota",
  aliases: ["glm-coding"],
  endpoint: "https://open.bigmodel.cn/api/monitor/usage/quota/limit",
  auth: {
    type: "header",
    name: "Authorization",
    value: "{key}",
    env: ["ZHIPU_API_KEY"],
    opencodeProviders: ["zhipu", "glm"],
  },
  fields: {
    plan: "data.level",
    used5h: { find: "data.limits", where: { type: ["CREDIT_LIMIT", "TOKENS_LIMIT"], unit: 3 }, value: "percentage" },
    used7d: { find: "data.limits", where: { type: ["CREDIT_LIMIT", "TOKENS_LIMIT"], unit: 6 }, value: "percentage" },
    resets5h: {
      find: "data.limits",
      where: { type: ["CREDIT_LIMIT", "TOKENS_LIMIT"], unit: 3 },
      value: "nextResetTime",
    },
    resets7d: {
      find: "data.limits",
      where: { type: ["CREDIT_LIMIT", "TOKENS_LIMIT"], unit: 6 },
      value: "nextResetTime",
    },
  },
})
