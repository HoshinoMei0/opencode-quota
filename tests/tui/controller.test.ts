import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { readConfigDocument } from "../../src/core/config.ts"
import { setLanguage } from "../../src/core/i18n.ts"
import { createBuiltinRegistry } from "../../src/providers/index.ts"
import { QuotaController } from "../../src/tui/controller.ts"
import { createFakeUi, withTempPaths, writeJson } from "../helpers.ts"

const now = Date.UTC(2026, 0, 10, 12, 0, 0)
const iso = (ms: number) => new Date(now + ms).toISOString()

const openkodoResponse = {
  plan: "Pro",
  window_5h_used_pct: 40,
  window_7d_used_pct: 20,
  plan_used_pct: 10,
  resets_5h_at: iso(3600_000),
  resets_7d_at: iso(2 * 86400_000),
  period_end: iso(20 * 86400_000),
  credits_included_micros: 10_000_000,
  credits_remaining_micros: 7_500_000,
}

function routedFetch(
  responses: Record<string, unknown | (() => Response)>,
  calls: Array<{ url: string; init?: RequestInit }>,
) {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const href = String(url)
    calls.push({ url: href, init })
    for (const [part, body] of Object.entries(responses)) {
      if (!href.includes(part)) continue
      if (typeof body === "function") return body()
      return new Response(JSON.stringify(body), { status: 200 })
    }
    return new Response("{}", { status: 404 })
  }) as typeof fetch
}

beforeEach(() => {
  setLanguage("zh")
})

afterEach(() => {
  setLanguage("zh")
})

describe("QuotaController", () => {
  it("shows empty state and list message without config file", async () => {
    await withTempPaths(async () => {
      const calls: Array<{ url: string }> = []
      const fake = createFakeUi()
      const controller = new QuotaController({
        registry: createBuiltinRegistry(),
        ui: fake.ui,
        env: {},
        fetchImpl: routedFetch({}, calls),
      })
      await controller.refresh(false)
      expect(controller.getSnapshot()).toMatchObject({ loaded: true, sources: [] })
      await controller.runCommand("/quota list")
      await controller.runCommand("/quota-list")
      expect(calls).toEqual([])
      expect(fake.alerts).toHaveLength(2)
      expect(fake.alerts[0]?.message).toContain("当前没有配置任何额度服务商")
      await controller.runCommand("/quota")
      expect(fake.toasts.at(-1)?.message).toBe("未添加服务商，使用 /quota add 添加")
      await controller.runCommand("/quota remove")
      expect(fake.toasts.at(-1)?.title).toBe("没有可移除的服务商")
    })
  })

  it("refreshes configured openkodo source and reports manual refresh toast", async () => {
    await withTempPaths(async ({ config }) => {
      await writeJson(path.join(config, "quota.json"), {
        sources: [{ preset: "openkodo", auth: { key: "ok-key" } }],
      })
      const calls: Array<{ url: string; init?: RequestInit }> = []
      const fake = createFakeUi()
      const controller = new QuotaController({
        registry: createBuiltinRegistry(),
        ui: fake.ui,
        now: () => now,
        env: {},
        fetchImpl: routedFetch({ openkodo: openkodoResponse }, calls),
      })
      await controller.refresh(false)
      const state = controller.getSnapshot().sources[0]!
      expect(state.config?.title).toBe("OpenKodo")
      expect(state.usage).toMatchObject({ plan: "Pro", used5h: 40, used7d: 20, usedMonth: 10, balance: 7.5 })
      expect((calls[0]!.init?.headers as Record<string, string>).Authorization).toBe("Bearer ok-key")
      await controller.runCommand("/quota")
      expect(fake.toasts.at(-1)).toEqual({
        title: "OpenKodo 额度已刷新",
        message: "Pro · 5h 60.0% · Week 80.0% · Month 90.0% · Balance $7.50"
          .replace("Week", "周")
          .replace("Month", "月")
          .replace("Balance", "余额"),
      })
    })
  })

  it("resolves keys from OpenCode config, env and OpenCode auth and lists status", async () => {
    await withTempPaths(async ({ config, data }) => {
      await writeJson(path.join(config, "quota.json"), {
        sources: [{ preset: "deepseek" }, { preset: "stepfun" }, { preset: "moonshot" }],
      })
      await writeJson(path.join(config, "opencode.json"), {
        providers: {
          deepseek: { options: { apiKey: "oc-ds-key" } },
          mock: { options: { apiKey: "host-ms-key", baseURL: "https://api.moonshot.cn/v1" } },
        },
      })
      await writeJson(path.join(data, "auth.json"), { stepfun: { access: "auth-sf-key" } })
      const calls: Array<{ url: string; init?: RequestInit }> = []
      const fake = createFakeUi()
      const controller = new QuotaController({
        registry: createBuiltinRegistry(),
        ui: fake.ui,
        now: () => now,
        env: {},
        fetchImpl: routedFetch(
          {
            deepseek: { balance_infos: [{ total_balance: "10.00" }] },
            stepfun: { balance: 20 },
            moonshot: { data: { available_balance: 30 } },
          },
          calls,
        ),
      })
      await controller.refresh(false)
      const headers = calls.map((call) => ({
        url: call.url,
        auth: (call.init?.headers as Record<string, string>).Authorization,
      }))
      expect(headers).toEqual([
        { url: "https://api.deepseek.com/user/balance", auth: "Bearer oc-ds-key" },
        { url: "https://api.stepfun.com/v1/accounts", auth: "Bearer auth-sf-key" },
        { url: "https://api.moonshot.cn/v1/users/me/balance", auth: "Bearer host-ms-key" },
      ])
      await controller.runCommand("list")
      const message = fake.alerts[0]!.message
      expect(message).toContain("密钥已填写（OpenCode 配置 deepseek）")
      expect(message).toContain("密钥已填写（OpenCode auth.json stepfun）")
      expect(message).toContain("密钥已填写（OpenCode 配置 mock · 同域名）")
    })
  })

  it("adds preset with prompt, updates key on duplicate and removes by name", async () => {
    await withTempPaths(async () => {
      const calls: Array<{ url: string; init?: RequestInit }> = []
      const fake = createFakeUi({ prompts: ["ds-key", "ds-key-2"] })
      const controller = new QuotaController({
        registry: createBuiltinRegistry(),
        ui: fake.ui,
        now: () => now,
        env: {},
        fetchImpl: routedFetch({ deepseek: { balance_infos: [{ total_balance: "88.00" }] } }, calls),
      })
      await controller.refresh(false)
      await controller.runCommand("/quota add deepseek")
      expect(fake.promptCalls).toHaveLength(1)
      expect(fake.promptCalls[0]!.title).toContain("DeepSeek")
      expect(controller.getSnapshot().sources[0]?.usage?.balance).toBe(88)
      expect(fake.toasts.some((toast) => toast.title === "已添加服务商")).toBe(true)

      await controller.runCommand("/quota add deepseek")
      expect(fake.promptCalls).toHaveLength(2)
      expect(fake.toasts.some((toast) => toast.title === "已更新密钥")).toBe(true)
      const doc = await readConfigDocument()
      expect(doc.data.sources[0].auth.key).toBe("ds-key-2")

      await controller.runCommand("/quota remove deepseek")
      expect(fake.toasts.some((toast) => toast.title === "已移除服务商")).toBe(true)
      expect(controller.getSnapshot().sources).toEqual([])
      expect((await readConfigDocument()).data.sources).toEqual([])
      await controller.runCommand("/quota remove deepseek")
      expect(fake.toasts.at(-1)?.title).toBe("没有可移除的服务商")
    })
  })

  it("adds via env key without prompting, supports interactive select add/remove", async () => {
    await withTempPaths(async ({ config }) => {
      await writeJson(path.join(config, "quota.json"), { sources: [{ preset: "deepseek", auth: { key: "ds-key" } }] })
      const calls: Array<{ url: string; init?: RequestInit }> = []
      const fake = createFakeUi({ selects: ["preset:openrouter-credits", "0"], prompts: ["or-key"] })
      const controller = new QuotaController({
        registry: createBuiltinRegistry(),
        ui: fake.ui,
        now: () => now,
        env: { OPENROUTER_API_KEY: "or-env-key" },
        fetchImpl: routedFetch(
          {
            deepseek: { balance_infos: [{ total_balance: "10.00" }] },
            credits: { data: { total_credits: 20, total_usage: 5 } },
          },
          calls,
        ),
      })
      await controller.refresh(false)
      await controller.runCommand("/quota add")
      expect(fake.selectCalls[0]!.options.some((option) => option.value === "preset:deepseek")).toBe(true)
      expect(fake.selectCalls[0]!.options.some((option) => option.value === "custom")).toBe(true)
      expect(fake.promptCalls).toHaveLength(0)
      expect(controller.getSnapshot().sources).toHaveLength(2)
      expect(controller.getSnapshot().sources[1]?.usage?.balance).toBe(15)
      expect((calls.at(-1)!.init?.headers as Record<string, string>).Authorization).toBe("Bearer or-env-key")

      await controller.runCommand("/quota remove")
      expect(fake.selectCalls[1]!.options).toHaveLength(2)
      expect(controller.getSnapshot().sources).toHaveLength(1)
      expect(controller.getSnapshot().sources[0]?.config?.title).toBe("OpenRouter (Credits)")
    })
  })

  it("handles custom balance and quota providers, removal selects and errors", async () => {
    await withTempPaths(async () => {
      const calls: Array<{ url: string; init?: RequestInit }> = []
      const fake = createFakeUi({
        selects: ["balance", "0", "quota"],
        prompts: [
          "自定义余额站",
          "https://custom.example/balance",
          "ck-secret",
          "data.balance",
          "¥",
          "1",
          "我的套餐站",
          "https://plan.example/usage",
          "pk-secret",
          "data.used5h",
          "",
          "",
          "",
        ],
      })
      const controller = new QuotaController({
        registry: createBuiltinRegistry(),
        ui: fake.ui,
        now: () => now,
        env: {},
        fetchImpl: routedFetch({ custom: { data: { balance: 9.9 } }, plan: { data: { used5h: 20 } } }, calls),
      })
      await controller.runCommand("/quota add custom")
      expect(controller.getSnapshot().sources[0]).toMatchObject({ title: "自定义余额站" })
      expect(controller.getSnapshot().sources[0]?.usage?.balance).toBe(9.9)
      await controller.runCommand("/quota remove")
      expect(controller.getSnapshot().sources).toEqual([])

      await controller.runCommand("/quota add custom")
      expect(controller.getSnapshot().sources[0]?.usage?.used5h).toBe(20)
      await controller.runCommand("/quota remove 我的套餐站")
      expect(controller.getSnapshot().sources).toEqual([])
      await controller.runCommand("/quota remove 我的套餐站")
      expect(fake.toasts.some((toast) => toast.title === "没有可移除的服务商")).toBe(true)

      await controller.runCommand("/quota add custom")
      fake.selectCalls.length = 0
      await controller.runCommand("/quota help")
      await controller.runCommand("/quota unknown")
      await controller.runCommand("/quota add nope")
      expect(fake.alerts.some((alert) => alert.title === "额度插件命令")).toBe(true)
      expect(fake.alerts.some((alert) => alert.title === "未知命令")).toBe(true)
      expect(fake.toasts.some((toast) => toast.title === "未知服务商")).toBe(true)
    })
  })

  it("supports partial failures, localization and timeouts", async () => {
    await withTempPaths(async ({ config }) => {
      await writeJson(path.join(config, "quota.json"), {
        sources: [{ preset: "deepseek", auth: { key: "ds-key" } }, { preset: "openrouter-credits" }],
      })
      const calls: Array<{ url: string; init?: RequestInit }> = []
      const fake = createFakeUi()
      const controller = new QuotaController({
        registry: createBuiltinRegistry(),
        ui: fake.ui,
        now: () => now,
        env: {},
        fetchImpl: routedFetch({ deepseek: { balance_infos: [{ total_balance: "110.00" }] } }, calls),
      })
      await controller.runCommand("/quota")
      expect(fake.toasts.at(-1)?.title).toBe("额度刷新部分失败")
      expect(controller.getSnapshot().sources[1]?.usage).toBeNull()
      expect(controller.getSnapshot().sources[1]?.error).toContain("未配置 OpenRouter (Credits) API Key")
    })
  })

  it("localizes controller output in English and Japanese", async () => {
    await withTempPaths(async ({ config }) => {
      await writeJson(path.join(config, "quota.json"), { sources: [{ preset: "deepseek", auth: { key: "k" } }] })
      for (const lang of ["en", "ja"] as const) {
        setLanguage(lang)
        const fake = createFakeUi()
        const controller = new QuotaController({
          registry: createBuiltinRegistry(),
          ui: fake.ui,
          now: () => now,
          env: {},
          fetchImpl: routedFetch({ deepseek: { balance_infos: [{ total_balance: "5.00" }] } }, []),
        })
        await controller.runCommand("/quota")
        const last = fake.toasts.at(-1)!
        expect(last.title).toBe(lang === "en" ? "DeepSeek quota refreshed" : "DeepSeek のクォータを更新しました")
        expect(last.message).toContain(lang === "en" ? "Balance" : "残高")
        await controller.runCommand("/quota list")
        expect(fake.alerts[0]?.message).toContain(lang === "en" ? "Config file" : "設定ファイル")
      }
    })
  })

  it("loads and unloads provider modules declared in quota.json", async () => {
    await withTempPaths(async ({ config }) => {
      const moduleFile = path.join(config, "ext.mjs")
      const { writeFile } = await import("node:fs/promises")
      await writeFile(
        moduleFile,
        `export default { id: "ext", title: "Ext", endpoint: "https://ext.example/usage", fields: { balance: "data.balance" } }`,
      )
      await writeJson(path.join(config, "quota.json"), {
        modules: ["./ext.mjs"],
        sources: [{ preset: "ext", auth: { key: "ext-key" } }],
      })
      const calls: Array<{ url: string; init?: RequestInit }> = []
      const fake = createFakeUi()
      const registry = createBuiltinRegistry()
      const controller = new QuotaController({
        registry,
        ui: fake.ui,
        now: () => now,
        env: {},
        fetchImpl: routedFetch({ ext: { data: { balance: 4.2 } } }, calls),
      })
      await controller.refresh(false)
      expect(registry.get("ext")?.title).toBe("Ext")
      expect(registry.loadedModules()).toHaveLength(1)
      expect(controller.getSnapshot().sources[0]?.usage?.balance).toBe(4.2)

      await writeJson(path.join(config, "quota.json"), { sources: [] })
      await controller.refresh(false)
      expect(registry.get("ext")).toBeUndefined()
      expect(registry.loadedModules()).toEqual([])
    })
  })

  it("times out hanging requests and aborts on dispose", async () => {
    await withTempPaths(async ({ config }) => {
      await writeJson(path.join(config, "quota.json"), { sources: [{ preset: "deepseek", auth: { key: "k" } }] })
      const fake = createFakeUi()
      const hangingFetch = ((_url: any, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")))
        })) as typeof fetch
      const controller = new QuotaController({
        registry: createBuiltinRegistry(),
        ui: fake.ui,
        now: () => now,
        env: {},
        fetchImpl: hangingFetch,
        requestTimeoutMs: 10,
      })
      await controller.refresh(false)
      expect(controller.getSnapshot().sources[0]?.error).toBe("请求超时")
      controller.dispose()
      await controller.refresh(false)
      expect(controller.getSnapshot().sources[0]?.error).toBe("请求超时")
    })
  })
})
