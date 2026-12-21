import { describe, expect, it } from "vitest"
import { fetchUsage } from "../../src/core/http.ts"
import { normalizeSourceConfig } from "../../src/core/provider.ts"
import { setLanguage } from "../../src/core/i18n.ts"
import type { OpenCodeContext, ProviderDefinition } from "../../src/core/types.ts"

const opencode: OpenCodeContext = { providers: {}, auth: {} }

function config(auth: any = { type: "bearer", key: "k" }, fields: any = { balance: "balance" }) {
  return normalizeSourceConfig({ title: "Demo", url: "https://demo.example/usage", auth, fields }, undefined, "demo")
}

describe("fetchUsage", () => {
  it("supports provider buildRequest/parse hooks and merges usage", async () => {
    const provider: ProviderDefinition = {
      id: "demo",
      title: "Demo",
      category: "quota",
      endpoint: "https://ignore.example",
      fields: { used5h: "used" },
      buildRequest: async ({ key }) => ({
        url: `https://built.example/usage?key=${key}`,
        method: "POST",
        headers: { "X-Token": key ?? "" },
      }),
      parse: (data: any) => ({
        plan: data.plan,
        used7d: data.weekly,
      }),
    }
    let captured: any
    const fetchImpl = (async (url: any, init: any) => {
      captured = { url: String(url), init }
      return new Response(JSON.stringify({ used: 25, weekly: 50, plan: "Team" }), { status: 200 })
    }) as typeof fetch
    const usage = await fetchUsage(config({ type: "bearer", key: "k" }, { used5h: "used" }), {
      provider,
      opencode,
      signal: new AbortController().signal,
      fetchImpl,
      env: {},
    })
    expect(captured).toMatchObject({
      url: "https://built.example/usage?key=k",
      init: { method: "POST", headers: { "X-Token": "k" } },
    })
    expect(usage).toMatchObject({ used5h: 25, used7d: 50, plan: "Team" })
  })

  it("supports auth none, missing key, HTTP errors and malformed responses", async () => {
    setLanguage("en")
    const okFetch = (body: unknown, status = 200) =>
      (async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })) as typeof fetch
    const noneUsage = await fetchUsage(config({ type: "none" }), {
      opencode,
      signal: new AbortController().signal,
      fetchImpl: okFetch({ balance: 5 }),
      env: {},
    })
    expect(noneUsage.balance).toBe(5)

    await expect(
      fetchUsage(config({ type: "bearer" }), {
        opencode,
        signal: new AbortController().signal,
        fetchImpl: okFetch({}),
        env: {},
      }),
    ).rejects.toThrow("No API key configured for Demo")

    await expect(
      fetchUsage(config(), {
        opencode,
        signal: new AbortController().signal,
        fetchImpl: okFetch("nope", 401),
        env: {},
      }),
    ).rejects.toThrow("HTTP 401")

    await expect(
      fetchUsage(config(), {
        opencode,
        signal: new AbortController().signal,
        fetchImpl: okFetch("not-json"),
        env: {},
      }),
    ).rejects.toThrow("Response is not valid JSON")

    await expect(
      fetchUsage(config(), {
        opencode,
        signal: new AbortController().signal,
        fetchImpl: okFetch(null),
        env: {},
      }),
    ).rejects.toThrow("Unexpected response format")
  })
})
