import { copyFile, unlink } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { defineProvider } from "./provider"
import type { ProviderDefinition } from "./types"

function toImportUrl(specifier: string, cacheBust: boolean): string {
  let url: URL
  if (/^(file|data|https?):/iu.test(specifier)) {
    url = new URL(specifier)
  } else {
    url = pathToFileURL(path.resolve(specifier))
  }
  if (cacheBust) url.searchParams.set("t", String(Date.now()))
  return url.href
}

let reloadCounter = 0

async function importFresh(specifier: string): Promise<any> {
  const isFile = !/^(data|https?):/iu.test(specifier)
  const filePath = specifier.startsWith("file:") ? fileURLToPath(specifier) : isFile ? path.resolve(specifier) : ""
  if (!filePath) return import(toImportUrl(specifier, true))
  const extension = path.extname(filePath)
  const copyPath = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath, extension)}.reload-${Date.now()}-${++reloadCounter}${extension}`,
  )
  await copyFile(filePath, copyPath)
  try {
    return await import(pathToFileURL(copyPath).href)
  } finally {
    await unlink(copyPath).catch(() => {})
  }
}

function extractProviders(module: any): any[] {
  const exported = module?.default ?? module?.providers ?? module?.provider
  if (!exported) return []
  return Array.isArray(exported) ? exported : [exported]
}

/** Runtime registry supporting independent provider registration and module load/unload. */
export class ProviderRegistry {
  private providers = new Map<string, ProviderDefinition>()
  private modules = new Map<string, string[]>()

  register(provider: ProviderDefinition, options: { replace?: boolean } = {}): ProviderDefinition {
    const normalized = defineProvider(provider)
    const existing = this.get(normalized.id)
    if (existing && existing.id === normalized.id && !options.replace) {
      throw new Error(`Provider "${normalized.id}" is already registered`)
    }
    if (existing && existing.id !== normalized.id) {
      if (!options.replace) throw new Error(`Provider alias "${normalized.id}" conflicts with "${existing.id}"`)
      this.unregister(existing.id)
    }
    if (options.replace) this.unregister(normalized.id)
    for (const alias of normalized.aliases ?? []) {
      const conflict = this.get(alias)
      if (conflict && conflict.id !== normalized.id) {
        if (!options.replace) throw new Error(`Provider alias "${alias}" conflicts with "${conflict.id}"`)
        this.unregister(conflict.id)
      }
    }
    this.providers.set(normalized.id, normalized)
    return normalized
  }

  unregister(idOrAlias: string): boolean {
    const provider = this.get(idOrAlias)
    if (!provider) return false
    this.providers.delete(provider.id)
    for (const [specifier, ids] of this.modules) {
      const next = ids.filter((id) => id !== provider.id)
      if (next.length === 0) this.modules.delete(specifier)
      else this.modules.set(specifier, next)
    }
    return true
  }

  get(idOrAlias: string | undefined): ProviderDefinition | undefined {
    if (!idOrAlias) return undefined
    const query = idOrAlias.trim().toLowerCase()
    if (!query) return undefined
    const direct = this.providers.get(query)
    if (direct) return direct
    for (const provider of this.providers.values()) {
      if (provider.aliases?.includes(query)) return provider
    }
    return undefined
  }

  resolve(idOrAlias: string | undefined): ProviderDefinition | undefined {
    const provider = this.get(idOrAlias)
    if (provider) return provider
    if (!idOrAlias) return undefined
    const query = idOrAlias.trim().toLowerCase()
    for (const candidate of this.providers.values()) {
      if (candidate.title.toLowerCase() === query) return candidate
    }
    return undefined
  }

  list(): ProviderDefinition[] {
    return [...this.providers.values()]
  }

  ids(): string[] {
    return [...this.providers.keys()]
  }

  has(idOrAlias: string): boolean {
    return Boolean(this.get(idOrAlias))
  }

  clear(): void {
    this.providers.clear()
    this.modules.clear()
  }

  loadedModules(): string[] {
    return [...this.modules.keys()]
  }

  async loadModule(specifier: string, options: { replace?: boolean } = {}): Promise<string[]> {
    const normalized = specifier.trim()
    if (!normalized) throw new Error("Provider module path cannot be empty")
    const module = await import(toImportUrl(normalized, false))
    const definitions = extractProviders(module)
    if (definitions.length === 0) {
      throw new Error(`Provider module "${normalized}" does not export a provider definition`)
    }
    const ids: string[] = []
    for (const definition of definitions) {
      const provider = this.register(definition, { replace: options.replace })
      ids.push(provider.id)
    }
    this.modules.set(normalized, ids)
    return ids
  }

  async reloadModule(specifier: string): Promise<string[]> {
    this.unloadModule(specifier)
    const normalized = specifier.trim()
    const module = await importFresh(normalized)
    const definitions = extractProviders(module)
    if (definitions.length === 0) {
      throw new Error(`Provider module "${normalized}" does not export a provider definition`)
    }
    const ids = definitions.map((definition) => this.register(definition, { replace: true }).id)
    this.modules.set(normalized, ids)
    return ids
  }

  unloadModule(specifier: string): boolean {
    const normalized = specifier.trim()
    const ids = this.modules.get(normalized)
    if (!ids) return false
    for (const id of ids) this.providers.delete(id)
    this.modules.delete(normalized)
    return true
  }
}
