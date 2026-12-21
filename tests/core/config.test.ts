import path from "node:path"
import { describe, expect, it } from "vitest"
import {
  configModulesFromDoc,
  rawSourceDescription,
  rawSourceKeyStatus,
  rawSourceTitle,
  rawSourcesFromDoc,
  readConfigDocument,
  resolveModulePath,
  saveSources,
} from "../../src/core/config.ts"
import { setLanguage } from "../../src/core/i18n.ts"
import { withTempPaths, writeJson } from "../helpers.ts"

describe("config document", () => {
  it("reads env, jsonc, json in priority order and validates errors", async () => {
    await withTempPaths(async ({ config, root }) => {
      expect((await readConfigDocument()).exists).toBe(false)

      await writeJson(path.join(config, "quota.json"), { sources: [{ preset: "deepseek" }] })
      await writeJson(path.join(config, "quota.jsonc"), { sources: [{ preset: "glm" }] })
      expect((await readConfigDocument()).data.sources[0].preset).toBe("glm")

      const explicit = path.join(root, "custom.jsonc")
      await writeJson(explicit, { sources: [{ preset: "openrouter" }] })
      process.env.OPENCODE_QUOTA_CONFIG = explicit
      expect((await readConfigDocument()).file).toBe(explicit)
      expect((await readConfigDocument()).data.sources[0].preset).toBe("openrouter")
    })

    await withTempPaths(async ({ config }) => {
      setLanguage("en")
      await writeJson(path.join(config, "quota.json"), [])
      await expect(readConfigDocument()).rejects.toThrow("Invalid config file format")
    })
  })

  it("extracts raw sources, modules, titles, descriptions and key statuses", () => {
    setLanguage("zh")
    expect(rawSourcesFromDoc({ preset: "deepseek" })).toEqual([{ preset: "deepseek" }])
    expect(rawSourcesFromDoc({ sources: [{ preset: "a" }, null, "x", { title: "b" }] })).toEqual([
      { preset: "a" },
      { title: "b" },
    ])
    expect(rawSourcesFromDoc(null)).toEqual([])
    expect(configModulesFromDoc({ modules: [" ./a.ts ", "", 3] })).toEqual(["./a.ts"])
    expect(rawSourceTitle({ title: "My Relay" }, 0)).toBe("My Relay")
    expect(rawSourceTitle({ preset: "deepseek" }, 0)).toBe("deepseek")
    expect(rawSourceTitle({}, 0)).toBe("服务商 #1")
    expect(rawSourceDescription({ provider: "deepseek" })).toBe("preset: deepseek")
    expect(rawSourceDescription({ url: "https://x.example" })).toBe("https://x.example")
    expect(rawSourceDescription({})).toBe("自定义")
    expect(rawSourceKeyStatus({ auth: { type: "none" } })).toBe("无需密钥")
    expect(rawSourceKeyStatus({ auth: { key: "k" } })).toBe("密钥已填写")
    expect(rawSourceKeyStatus({ auth: { key: "{env:MISSING_X}" } })).toBe("密钥未填写（{env:...} 变量未设置）")
    expect(rawSourceKeyStatus({})).toBe("密钥未填写")
  })

  it("saves sources preserving top-level settings and resolves module paths", async () => {
    await withTempPaths(async ({ config }) => {
      const file = path.join(config, "quota.json")
      await saveSources(file, { language: "en", sources: [{ preset: "deepseek" }] }, [])
      expect((await readConfigDocument()).data).toEqual({ language: "en", sources: [] })
      await saveSources(file, { preset: "deepseek" }, [{ preset: "glm" }])
      expect((await readConfigDocument()).data).toEqual({ sources: [{ preset: "glm" }] })
    })
    expect(resolveModulePath("./providers/x.ts", "/tmp/config/quota.json")).toBe("/tmp/config/providers/x.ts")
    expect(resolveModulePath("/abs/x.ts", "/tmp/config/quota.json")).toBe("/abs/x.ts")
    expect(resolveModulePath("file:///abs/x.ts", "/tmp/config/quota.json")).toBe("file:///abs/x.ts")
  })
})
