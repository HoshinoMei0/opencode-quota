import path from "node:path"
import { describe, expect, it } from "vitest"
import { extractOpenCodeContext, loadOpenCodeContext } from "../../src/core/opencode.ts"
import { withTempPaths, writeJson } from "../helpers.ts"

describe("opencode context", () => {
  it("extracts provider metadata and keys from config/auth objects", () => {
    const ctx = extractOpenCodeContext(
      {
        providers: {
          openkodo: { settings: { apiKey: "ok-key", baseURL: "https://api.openkodo.ai/v1" } },
          deepseek: { options: { api_key: "ds-key", base_url: "https://api.deepseek.com", headers: { "X-A": "1" } } },
        },
        provider: { moonshot: { key: "ms-key" } },
      },
      {
        opencode: { access: "oauth-access" },
        kimi: { token: "kimi-token" },
        empty: {},
      },
    )
    expect(ctx.providers.openkodo).toMatchObject({ apiKey: "ok-key", baseURL: "https://api.openkodo.ai/v1" })
    expect(ctx.providers.deepseek).toMatchObject({
      apiKey: "ds-key",
      baseURL: "https://api.deepseek.com",
      headers: { "X-A": "1" },
    })
    expect(ctx.providers.moonshot.apiKey).toBe("ms-key")
    expect(ctx.auth.opencode.key).toBe("oauth-access")
    expect(ctx.auth.kimi.key).toBe("kimi-token")
    expect(ctx.auth.empty).toBeUndefined()
  })

  it("loads from OpenCode config and auth files in XDG paths", async () => {
    await withTempPaths(async ({ config, data }) => {
      await writeJson(path.join(config, "opencode.jsonc"), {
        providers: { deepseek: { options: { apiKey: "file-key" } } },
      })
      await writeJson(path.join(data, "auth.json"), { opencode: { type: "oauth", access: "file-oauth" } })
      const ctx = await loadOpenCodeContext()
      expect(ctx.configPath).toBe(path.join(config, "opencode.jsonc"))
      expect(ctx.authPath).toBe(path.join(data, "auth.json"))
      expect(ctx.providers.deepseek.apiKey).toBe("file-key")
      expect(ctx.auth.opencode.key).toBe("file-oauth")
    })
  })

  it("returns empty context when files are missing", async () => {
    await withTempPaths(async () => {
      const ctx = await loadOpenCodeContext()
      expect(ctx.providers).toEqual({})
      expect(ctx.auth).toEqual({})
    })
  })
})
