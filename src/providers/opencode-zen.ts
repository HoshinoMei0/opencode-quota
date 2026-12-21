import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "opencode",
  title: "OpenCode Zen",
  description: "OpenCode Zen pay-as-you-go balance from the Console billing endpoint",
  category: "balance",
  aliases: ["zen", "opencode-zen"],
  endpoint: "https://opencode.ai/console/api/billing/status",
  headers: { "x-org-id": "{env:OPENCODE_ORG_ID}" },
  auth: {
    type: "bearer",
    env: ["OPENCODE_API_KEY"],
    opencodeProviders: ["opencode", "opencode-go"],
  },
  fields: {
    plan: "mode",
    balance: "balanceMicroCents",
  },
  balanceScale: 100_000_000,
  currency: "$",
})
