import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { defineProvider } from "../../src/core/provider.ts"
import { ProviderRegistry } from "../../src/core/registry.ts"

function provider(id: string, aliases: string[] = []) {
  return defineProvider({
    id,
    title: id.toUpperCase(),
    category: "balance",
    aliases,
    endpoint: `https://${id}.example/usage`,
    fields: { balance: "balance" },
  })
}

describe("ProviderRegistry", () => {
  it("supports register, alias lookup, duplicate handling, unregister and clear", () => {
    const registry = new ProviderRegistry()
    const demo = registry.register(provider("demo", ["alias"]))
    expect(demo.id).toBe("demo")
    expect(registry.get("alias")?.id).toBe("demo")
    expect(registry.resolve("alias")?.id).toBe("demo")
    expect(registry.resolve("DEMO")?.id).toBe("demo")
    expect(registry.resolve("Demo")?.id).toBe("demo")
    expect(() => registry.register(provider("demo"))).toThrow('Provider "demo" is already registered')
    expect(() => registry.register(provider("other", ["alias"]))).toThrow(
      'Provider alias "alias" conflicts with "demo"',
    )
    expect(registry.register(provider("demo2", ["alias"]), { replace: true }).id).toBe("demo2")
    expect(registry.get("alias")?.id).toBe("demo2")
    expect(registry.unregister("alias")).toBe(true)
    expect(registry.unregister("alias")).toBe(false)
    registry.register(provider("x"))
    registry.clear()
    expect(registry.list()).toEqual([])
  })

  it("loads, reloads and unloads provider modules", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "quota-module-"))
    try {
      const file = path.join(dir, "ext.mjs")
      const content = (balance: string) => `export default {
        id: "ext",
        title: "Ext",
        endpoint: "https://ext.example/usage",
        fields: { balance: "${balance}" }
      }`
      await writeFile(file, content("a"), "utf8")
      const registry = new ProviderRegistry()
      expect(await registry.loadModule(file)).toEqual(["ext"])
      expect(registry.get("ext")?.fields.balance).toBe("a")
      expect(registry.loadedModules()).toEqual([file])
      await writeFile(file, content("b"), "utf8")
      expect(await registry.reloadModule(file)).toEqual(["ext"])
      expect(registry.get("ext")?.fields.balance).toBe("b")
      expect(registry.unloadModule(file)).toBe(true)
      expect(registry.get("ext")).toBeUndefined()
      expect(registry.unloadModule(file)).toBe(false)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it("rejects invalid provider modules", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "quota-module-"))
    try {
      const file = path.join(dir, "empty.mjs")
      await writeFile(file, "export default null", "utf8")
      const registry = new ProviderRegistry()
      await expect(registry.loadModule(file)).rejects.toThrow("does not export a provider definition")
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
