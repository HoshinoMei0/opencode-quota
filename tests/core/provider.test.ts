import { describe, expect, it } from "vitest"
import {
  defineProvider,
  mergeProviderConfig,
  normalizeSourceConfig,
  sourceProviderId,
} from "../../src/core/provider.ts"
import { setLanguage } from "../../src/core/i18n.ts"

const base = {
  id: "Demo",
  title: "Demo",
  endpoint: "https://api.demo.example/usage",
  fields: { balance: "data.balance" },
}

describe("provider helpers", () => {
  it("defines provider with defaults and validates input", () => {
    setLanguage("en")
    const provider = defineProvider({ ...base, aliases: ["DEMO", "demo", " demo-2 "], auth: {} } as any)
    expect(provider.id).toBe("demo")
    expect(provider.category).toBe("balance")
    expect(provider.aliases).toEqual(["demo-2"])
    expect(provider.auth).toEqual({
      type: "bearer",
      opencodeProviders: ["demo"],
      name: undefined,
      value: undefined,
      key: undefined,
    })
    expect(() => defineProvider({ ...base, id: "Bad Id" } as any)).toThrow("Invalid provider id")
    expect(() => defineProvider({ ...base, endpoint: "ftp://x" })).toThrow("Invalid url")
    expect(() => defineProvider({ ...base, fields: null as any })).toThrow("fields must be an object")
  })

  it("merges provider defaults with source overrides deeply", () => {
    const provider = defineProvider({
      ...base,
      headers: { "X-A": "1" },
      auth: { type: "header", name: "Authorization", value: "{key}", env: ["DEMO_KEY"] },
      fields: { balance: "data.balance", usedMonth: "data.used" },
      balanceScale: 100,
      currency: "¥",
    })
    const merged = mergeProviderConfig(provider, {
      auth: { key: "{env:KEY}" },
      headers: { "X-B": "2" },
      fields: { plan: "data.plan" },
      title: "Custom",
    })
    expect(merged).toMatchObject({
      title: "Custom",
      url: provider.endpoint,
      auth: { type: "header", name: "Authorization", key: "{env:KEY}", env: ["DEMO_KEY"] },
      headers: { "X-A": "1", "X-B": "2" },
      fields: { balance: "data.balance", usedMonth: "data.used", plan: "data.plan" },
      balanceScale: 100,
      currency: "¥",
    })
  })

  it("normalizes source config and reports localized errors", () => {
    setLanguage("en")
    const config = normalizeSourceConfig(
      { title: "Demo", url: "https://api.demo.example/usage", auth: { type: "none" }, fields: {} },
      undefined,
      "preset:demo",
    )
    expect(config).toMatchObject({
      title: "Demo",
      url: "https://api.demo.example/usage",
      method: "GET",
      currency: "$",
      balanceScale: 1,
      auth: { type: "none" },
      providerId: undefined,
    })
    expect(() => normalizeSourceConfig({ title: "x" }, undefined, "preset:x")).toThrow(
      "No quota endpoint url configured (preset:x)",
    )
    expect(() => normalizeSourceConfig({ url: "bad" }, undefined, "preset:x")).toThrow("Invalid url: bad")
    expect(() =>
      normalizeSourceConfig({ url: "https://x.example", auth: { type: "bad" as any } }, undefined, "x"),
    ).toThrow("Unknown auth.type: bad")
    expect(() => normalizeSourceConfig({ url: "https://x.example", balanceScale: 0 }, undefined, "x")).toThrow(
      "balanceScale must be a positive number",
    )
  })

  it("reads source provider id from provider or legacy preset", () => {
    expect(sourceProviderId({ provider: "DeepSeek" })).toBe("deepseek")
    expect(sourceProviderId({ preset: "glm" })).toBe("glm")
    expect(sourceProviderId({ provider: "x", preset: "y" })).toBe("x")
    expect(sourceProviderId({})).toBeUndefined()
  })
})
