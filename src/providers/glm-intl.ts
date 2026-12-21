import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "glm-intl",
  title: "GLM Coding Plan (Z.ai)",
  category: "quota",
  aliases: ["zai"],
  endpoint: "https://api.z.ai/api/monitor/usage/quota/limit",
  auth: {
    type: "header",
    name: "Authorization",
    value: "{key}",
    env: ["ZAI_API_KEY", "ZHIPU_API_KEY"],
    opencodeProviders: ["zai", "glm-intl", "zhipu"],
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
