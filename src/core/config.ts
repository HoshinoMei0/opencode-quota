import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { resolveSecret } from "./auth"
import { t } from "./i18n"
import { parseJsonc } from "./jsonc"
import { defaultQuotaConfigPath, quotaConfigCandidates } from "./paths"
import type { ConfigDocument, RawConfig } from "./types"

export async function readConfigDocument(): Promise<ConfigDocument> {
  for (const file of quotaConfigCandidates()) {
    let text: string
    try {
      text = await readFile(file, "utf8")
    } catch (error: any) {
      if (error?.code === "ENOENT") continue
      throw new Error(t("readError", { file, error: error?.message ?? error }))
    }
    let parsed: any
    try {
      parsed = parseJsonc(text)
    } catch (error) {
      throw new Error(t("parseError", { file, error: error instanceof Error ? error.message : String(error) }))
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(t("formatError", { file }))
    }
    return { file, exists: true, data: parsed }
  }
  return { file: defaultQuotaConfigPath(), exists: false, data: null }
}

export function rawSourcesFromDoc(data: any): RawConfig[] {
  if (!data || typeof data !== "object" || Array.isArray(data)) return []
  if (Array.isArray(data.sources)) {
    return data.sources.filter(
      (item: any): item is RawConfig => Boolean(item) && typeof item === "object" && !Array.isArray(item),
    )
  }
  return [data as RawConfig]
}

export function configModulesFromDoc(data: any): string[] {
  if (!data || typeof data !== "object" || Array.isArray(data)) return []
  if (!Array.isArray(data.modules)) return []
  return data.modules
    .map((item: unknown) => (typeof item === "string" ? item.trim() : ""))
    .filter((item: string): item is string => Boolean(item))
}

export async function saveSources(file: string, data: any, sources: RawConfig[]): Promise<void> {
  const document =
    data && typeof data === "object" && !Array.isArray(data) && Array.isArray(data.sources)
      ? { ...data, sources }
      : { sources }
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, `${JSON.stringify(document, null, 2)}\n`, "utf8")
}

export function rawSourceTitle(raw: any, index: number): string {
  if (raw && typeof raw === "object") {
    if (typeof raw.title === "string" && raw.title.trim()) return raw.title.trim()
    const presetName =
      typeof raw.provider === "string" ? raw.provider.trim() : typeof raw.preset === "string" ? raw.preset.trim() : ""
    if (presetName) return presetName
  }
  return t("fallbackProvider", { index: index + 1 })
}

export function rawSourceDescription(raw: any): string {
  if (!raw || typeof raw !== "object") return t("unknown")
  const presetName =
    typeof raw.provider === "string" ? raw.provider.trim() : typeof raw.preset === "string" ? raw.preset.trim() : ""
  if (presetName) return `preset: ${presetName}${raw.url ? ` · ${raw.url}` : ""}`
  if (typeof raw.url === "string") return raw.url
  return t("custom")
}

export function rawSourceKeyStatus(raw: any): string {
  if (!raw || typeof raw !== "object") return t("keyMissing")
  const auth = raw.auth && typeof raw.auth === "object" ? raw.auth : {}
  const type = typeof auth.type === "string" ? auth.type : "bearer"
  if (type === "none") return t("keyNotNeeded")
  const rawKey = typeof auth.key === "string" ? auth.key.trim() : ""
  if (!rawKey) return t("keyMissing")
  if (resolveSecret(rawKey)) return t("keyFilled")
  return t("keyEnvUnset")
}

export function resolveModulePath(modulePath: string, configFile: string): string {
  if (/^(file|data|https?):/iu.test(modulePath) || path.isAbsolute(modulePath)) return modulePath
  return path.resolve(path.dirname(configFile), modulePath)
}
