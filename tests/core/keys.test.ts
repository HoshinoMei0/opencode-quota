import { describe, expect, it } from "vitest"
import { defineProvider } from "../../src/core/provider.ts"
import { resolveKey } from "../../src/core/keys.ts"

const provider = defineProvider({
  id: "deepseek",
  title: "DeepSeek",
  endpoint: "https://api.deepseek.com/user/balance",
  auth: { type: "bearer", env: ["CUSTOM_KEY"], opencodeProviders: ["deepseek", "deepseek-alt"] },
  fields: { balance: "balance" },
})

describe("resolveKey", () => {
  const opencode = {
    providers: {
      deepseek: { id: "deepseek", apiKey: "opencode-config-key", baseURL: "https://api.deepseek.com/v1" },
      proxy: { id: "proxy", apiKey: "host-key", baseURL: "https://other.example/v1" },
    },
    auth: {
      "deepseek-auth": { key: "auth-key" },
      proxy: { key: "proxy-auth-key" },
    },
  }

  it("prefers explicit, then env, then OpenCode config/auth/host", () => {
    expect(
      resolveKey({
        auth: { key: "explicit-key" },
        provider,
        endpoint: provider.endpoint,
        opencode,
        env: { CUSTOM_KEY: "env-key" },
      }),
    ).toMatchObject({ key: "explicit-key", origin: "explicit" })

    expect(
      resolveKey({ auth: {}, provider, endpoint: provider.endpoint, opencode, env: { CUSTOM_KEY: "env-key" } }),
    ).toMatchObject({ key: "env-key", origin: "env", envName: "CUSTOM_KEY" })

    expect(
      resolveKey({
        auth: {},
        provider,
        endpoint: provider.endpoint,
        opencode,
        env: { DEEPSEEK_API_KEY: "derived-env" },
      }),
    ).toMatchObject({ key: "derived-env", origin: "env", envName: "DEEPSEEK_API_KEY" })

    expect(resolveKey({ auth: {}, provider, endpoint: provider.endpoint, opencode, env: {} })).toMatchObject({
      key: "opencode-config-key",
      origin: "opencode-config",
      opencodeProvider: "deepseek",
    })
  })

  it("uses auth.json entries and host matching", () => {
    const authOnly = { providers: {}, auth: { "deepseek-alt": { access: "auth-access" } } }
    expect(resolveKey({ auth: {}, provider, endpoint: provider.endpoint, opencode: authOnly, env: {} })).toMatchObject({
      key: "auth-access",
      origin: "opencode-auth",
      opencodeProvider: "deepseek-alt",
    })
    const hostOnly = {
      providers: { other: { id: "other", apiKey: "same-host-key", baseURL: "https://api.deepseek.com/v1" } },
      auth: {},
    }
    expect(resolveKey({ auth: {}, provider, endpoint: provider.endpoint, opencode: hostOnly, env: {} })).toMatchObject({
      key: "same-host-key",
      origin: "opencode-host",
      opencodeProvider: "other",
    })
  })

  it("returns none when nothing matches", () => {
    expect(
      resolveKey({ auth: {}, provider, endpoint: provider.endpoint, opencode: { providers: {}, auth: {} }, env: {} }),
    ).toEqual({
      origin: "none",
    })
  })
})
