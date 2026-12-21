import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "minimax-intl",
  title: "MiniMax M Plan (Intl)",
  category: "quota",
  endpoint: "https://api.minimax.io/backend/account/token_plan/remains_percent",
  auth: {
    type: "bearer",
    env: ["MINIMAX_API_KEY"],
    opencodeProviders: ["minimax", "minimax-intl", "minimaxi"],
  },
  fields: {
    used5h: { find: "model_remains", where: { model_name: "general" }, value: "current_interval_used_percent" },
    used7d: { find: "model_remains", where: { model_name: "general" }, value: "current_weekly_used_percent" },
    resets5h: { find: "model_remains", where: { model_name: "general" }, value: "end_time" },
    resets7d: { find: "model_remains", where: { model_name: "general" }, value: "weekly_end_time" },
  },
})
