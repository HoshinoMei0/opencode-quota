import { readFile } from "node:fs/promises"
import { parseJsonc } from "./jsonc"
import { resolveSecret } from "./auth"
import { opencodeAuthCandidates, opencodeConfigCandidates } from "./paths"
import type { OpenCodeAuthEntry, OpenCodeContext, OpenCodeProviderInfo } from "./types"

async function readJsoncFile(file: string): Promise<any | undefined> {
  try {
    return parseJsonc(await readFile(file, "utf8"))
  } catch {
    return undefined
  }
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    const resolved = resolveSecret(value)
    if (resolved) return resolved
  }
  return undefined
}

function readProviderInfo(id: string, raw: any): OpenCodeProviderInfo {
  const options = raw?.options && typeof raw.options === "object" ? raw.options : {}
  const settings = raw?.settings && typeof raw.settings === "object" ? raw.settings : {}
  const apiKey = firstString(
    settings.apiKey,
    settings.api_key,
    settings.key,
    raw?.apiKey,
    raw?.api_key,
    raw?.key,
    options.apiKey,
    options.api_key,
    options.key,
  )
  const baseURL = firstString(
    settings.baseURL,
    settings.baseUrl,
    settings.base_url,
    raw?.baseURL,
    raw?.baseUrl,
    raw?.base_url,
    options.baseURL,
    options.baseUrl,
    options.base_url,
  )
  const headers: Record<string, string> = {}
  for (const source of [raw?.headers, settings.headers, options.headers]) {
    if (!source || typeof source !== "object") continue
    for (const [name, value] of Object.entries(source)) {
      if (typeof value === "string") headers[name] = value
    }
  }
  return { id, apiKey, baseURL, headers: Object.keys(headers).length ? headers : undefined }
}

function readAuthEntry(raw: any): OpenCodeAuthEntry | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const key = firstString(
    raw.key,
    raw.apiKey,
    raw.api_key,
    raw.token,
    raw.access,
    raw.accessToken,
    raw.access_token,
    raw.oauth?.access,
    raw.oauth?.accessToken,
    raw.credentials?.access,
  )
  if (!key) return undefined
  return {
    key,
    token: typeof raw.token === "string" ? raw.token : undefined,
    access: typeof raw.access === "string" ? raw.access : undefined,
  }
}

export function extractOpenCodeContext(
  config: any,
  auth: any,
  paths: { configPath?: string; authPath?: string } = {},
): OpenCodeContext {
  const providers: Record<string, OpenCodeProviderInfo> = {}
  for (const map of [config?.providers, config?.provider]) {
    if (!map || typeof map !== "object" || Array.isArray(map)) continue
    for (const [id, raw] of Object.entries(map)) {
      if (!raw || typeof raw !== "object") continue
      providers[id] = readProviderInfo(id, raw)
    }
  }

  const authEntries: Record<string, OpenCodeAuthEntry> = {}
  if (auth && typeof auth === "object" && !Array.isArray(auth)) {
    for (const [id, raw] of Object.entries(auth)) {
      const entry = readAuthEntry(raw)
      if (entry) authEntries[id] = entry
    }
  }
  return { providers, auth: authEntries, ...paths }
}

/** Load provider metadata and credentials from OpenCode's own config/auth files. */
export async function loadOpenCodeContext(): Promise<OpenCodeContext> {
  let configPath: string | undefined
  let config: any
  for (const file of opencodeConfigCandidates()) {
    const parsed = await readJsoncFile(file)
    if (parsed !== undefined) {
      config = parsed
      configPath = file
      break
    }
  }

  let authPath: string | undefined
  let auth: any
  for (const file of opencodeAuthCandidates()) {
    const parsed = await readJsoncFile(file)
    if (parsed !== undefined) {
      auth = parsed
      authPath = file
      break
    }
  }

  return extractOpenCodeContext(config, auth, { configPath, authPath })
}
