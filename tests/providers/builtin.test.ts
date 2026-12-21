import { describe, expect, it } from "vitest"
import { fetchUsage } from "../../src/core/http.ts"
import { mergeProviderConfig, normalizeSourceConfig } from "../../src/core/provider.ts"
import { createBuiltinRegistry } from "../../src/providers/index.ts"
import type { OpenCodeContext, ProviderDefinition, RawConfig } from "../../src/core/types.ts"

const registry = createBuiltinRegistry()
const emptyOpencode: OpenCodeContext = { providers: {}, auth: {} }

async function fetchProvider(
  providerId: string,
  data: unknown,
  options: { source?: RawConfig; env?: NodeJS.ProcessEnv } = {},
) {
  const provider = registry.get(providerId) as ProviderDefinition
  expect(provider).toBeDefined()
  const source: RawConfig = {
    auth: { key: "test-key" },
    ...options.source,
  }
  const merged = mergeProviderConfig(provider, source)
  const config = normalizeSourceConfig(merged, provider, `preset:${providerId}`)
  let captured: { url: string; init: RequestInit | undefined } | undefined
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    captured = { url: String(url), init }
    return new Response(JSON.stringify(data), { status: 200 })
  }) as typeof fetch
  const usage = await fetchUsage(config, {
    provider,
    opencode: emptyOpencode,
    signal: new AbortController().signal,
    fetchImpl,
    env: options.env ?? {},
  })
  return { usage, captured: captured! }
}

describe("built-in providers", () => {
  it("registers all built-in providers with unique ids and aliases", () => {
    const ids = registry.ids()
    expect(ids).toEqual(
      expect.arrayContaining([
        "openkodo",
        "opencode",
        "opencode-go",
        "deepseek",
        "moonshot",
        "moonshot-intl",
        "stepfun",
        "stepfun-intl",
        "openrouter",
        "openrouter-credits",
        "siliconflow",
        "siliconflow-intl",
        "novita",
        "ppio",
        "ai302",
        "api2d",
        "glm",
        "glm-intl",
        "kimi-code",
        "kimi-code-intl",
        "minimax",
        "minimax-intl",
      ]),
    )
    expect(new Set(ids).size).toBe(ids.length)
    expect(registry.get("zen")?.id).toBe("opencode")
    expect(registry.get("kimi")?.id).toBe("moonshot")
    expect(registry.get("302")?.id).toBe("ai302")
    expect(registry.get("glm-coding")?.id).toBe("glm")
  })

  it("parses openkodo quota and balance", async () => {
    const { usage, captured } = await fetchProvider("openkodo", {
      plan: "Pro",
      window_5h_used_pct: 40,
      window_7d_used_pct: 20,
      plan_used_pct: 10,
      credits_remaining_micros: 7_500_000,
      resets_5h_at: "2026-01-01T00:00:00Z",
    })
    expect(captured.url).toBe("https://api.openkodo.ai/api/plugin/usage")
    expect((captured.init?.headers as Record<string, string>).Authorization).toBe("Bearer test-key")
    expect(usage).toMatchObject({ plan: "Pro", used5h: 40, used7d: 20, usedMonth: 10, balance: 7.5 })
  })

  it("parses OpenCode Go usage windows", async () => {
    const { usage, captured } = await fetchProvider("opencode-go", {
      usage: {
        rolling: { status: "ok", percent: 30, resetsAt: "2026-11-21T15:00:00.000Z" },
        weekly: { status: "rate-limited", percent: 100, resetsAt: "2026-11-23T00:00:00.000Z" },
        monthly: { status: "ok", percent: 50, resetsAt: "2026-12-01T00:00:00.000Z" },
      },
    })
    expect(captured.url).toBe("https://opencode.ai/inference/go/v1/usage")
    expect(usage).toMatchObject({ used5h: 30, used7d: 100, usedMonth: 50 })
    expect(usage.resets5h).toBe("2026-11-21T15:00:00.000Z")
  })

  it("parses OpenCode Zen balance with workspace header", async () => {
    const provider = registry.get("opencode") as ProviderDefinition
    const merged = mergeProviderConfig(provider, { auth: { key: "oc-key" }, headers: { "x-org-id": "wrk_test" } })
    const config = normalizeSourceConfig(merged, provider, "preset:opencode")
    let headers: Record<string, string> = {}
    const fetchImpl = (async (_url: any, init?: RequestInit) => {
      headers = init?.headers as Record<string, string>
      return new Response(
        JSON.stringify({ mode: "pay-as-you-go", balanceMicroCents: "1049350218", availableMicroCents: "1049350218" }),
        { status: 200 },
      )
    }) as typeof fetch
    const usage = await fetchUsage(config, {
      provider,
      opencode: emptyOpencode,
      signal: new AbortController().signal,
      fetchImpl,
      env: {},
    })
    expect(headers["x-org-id"]).toBe("wrk_test")
    expect(usage.plan).toBe("pay-as-you-go")
    expect(usage.balance).toBeCloseTo(10.49350218)
  })

  it.each([
    ["deepseek", { balance_infos: [{ total_balance: "110.50" }] }, { balance: 110.5 }],
    ["moonshot", { data: { available_balance: 49.5 } }, { balance: 49.5 }],
    ["moonshot-intl", { data: { available_balance: 20 } }, { balance: 20 }],
    ["stepfun", { balance: 12.5 }, { balance: 12.5 }],
    ["stepfun-intl", { balance: 3 }, { balance: 3 }],
    [
      "openrouter",
      { data: { label: "key", usage: 25, limit: 100, limit_remaining: 75 } },
      { plan: "key", usedMonth: 25, balance: 75 },
    ],
    ["openrouter-credits", { data: { total_credits: 100.5, total_usage: 25.75 } }, { balance: 74.75 }],
    ["siliconflow", { data: { name: "acct", totalBalance: "9.9" } }, { plan: "acct", balance: 9.9 }],
    ["siliconflow-intl", { data: { name: "acct", totalBalance: "19.9" } }, { plan: "acct", balance: 19.9 }],
    ["novita", { availableBalance: "1000000" }, { balance: 100 }],
    ["ppio", { availableBalance: "12345" }, { balance: 1.2345 }],
    ["ai302", { data: { balance: "42.5" } }, { balance: 42.5 }],
    ["api2d", { total_available: 1234 }, { balance: 1234 }],
  ])("parses balance provider %s", async (id, data, expected) => {
    const { usage } = await fetchProvider(id as string, data)
    expect(usage).toMatchObject(expected)
  })

  it.each(["glm", "glm-intl"])("parses %s plan windows by type/unit", async (id) => {
    const { usage, captured } = await fetchProvider(id as string, {
      code: 200,
      data: {
        level: "pro",
        limits: [
          { type: "TIME_LIMIT", unit: 5, percentage: 5 },
          { type: "CREDIT_LIMIT", unit: 3, percentage: 35, nextResetTime: 1788417614736 },
          { type: "CREDIT_LIMIT", unit: 6, percentage: 61, nextResetTime: 1788933313998 },
        ],
      },
    })
    expect(usage).toMatchObject({
      plan: "pro",
      used5h: 35,
      used7d: 61,
      resets5h: "1788417614736",
      resets7d: "1788933313998",
    })
    expect((captured.init?.headers as Record<string, string>).Authorization).toBe("test-key")
  })

  it("parses Kimi Code new and legacy shapes", async () => {
    const modern = await fetchProvider("kimi-code", {
      usages: {
        limit_5h: { used_ratio: 0.25, reset_time: "2026-01-01T00:00:00Z" },
        limit_7d: { used_ratio: 0.5, reset_time: "2026-01-02T00:00:00Z" },
        limit_month_total: { used_ratio: 0.1, reset_time: "2026-02-01T00:00:00Z" },
      },
    })
    expect(modern.usage).toMatchObject({ used5h: 25, used7d: 50, usedMonth: 10 })
    expect((modern.captured.init?.headers as Record<string, string>)["User-Agent"]).toBe("KimiCLI/1.6")

    const legacy = await fetchProvider("kimi-code", {
      limits: [{ detail: { limit: 60, remaining: 42.5, resetTime: "2026-01-01T00:00:00Z" } }],
      usage: { limit: 600, remaining: 512, resetTime: "2026-01-02T00:00:00Z" },
    })
    expect(legacy.usage.used5h).toBeCloseTo((1 - 42.5 / 60) * 100)
    expect(legacy.usage.used7d).toBeCloseTo((1 - 512 / 600) * 100)

    const intl = await fetchProvider("kimi-code-intl", { usages: { limit_5h: { used_ratio: 0.2 } } })
    expect(intl.captured.url).toBe("https://api.kimi.ai/coding/v1/usages")
    expect(intl.usage.used5h).toBe(20)
  })

  it.each(["minimax", "minimax-intl"])("parses %s general entry and percent strings", async (id) => {
    const { usage, captured } = await fetchProvider(id as string, {
      model_remains: [
        { model_name: "video", current_interval_used_percent: "99%", current_weekly_used_percent: "99%" },
        {
          model_name: "general",
          current_interval_used_percent: "8%",
          current_weekly_used_percent: "19%",
          end_time: 1796731215319,
          weekly_end_time: 1797274352477,
        },
      ],
      base_resp: { status_code: 0 },
    })
    expect(usage).toMatchObject({ used5h: 8, used7d: 19, resets5h: "1796731215319", resets7d: "1797274352477" })
    expect(captured.url).toContain(id === "minimax" ? "api.minimaxi.com" : "api.minimax.io")
  })
})
