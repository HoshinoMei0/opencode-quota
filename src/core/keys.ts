import { envNamesFor, resolveSecret } from "./auth"
import type { AuthConfig, KeyResolution, OpenCodeContext, ProviderDefinition } from "./types"

function hostOf(url: string | undefined): string | undefined {
  if (!url) return undefined
  try {
    return new URL(url).host.toLowerCase()
  } catch {
    return undefined
  }
}

export type ResolveKeyOptions = {
  auth: AuthConfig
  provider?: ProviderDefinition
  providerId?: string
  endpoint?: string
  opencode: OpenCodeContext
  env?: NodeJS.ProcessEnv
}

/** Resolve a provider API key from explicit config, env, or OpenCode config/auth. */
export function resolveKey(options: ResolveKeyOptions): KeyResolution {
  const env = options.env ?? process.env
  const provider = options.provider
  const auth: AuthConfig = {
    ...(provider?.auth ?? {}),
    ...options.auth,
    env: [...(provider?.auth?.env ?? []), ...(options.auth.env ?? [])],
    opencodeProviders: [...(provider?.auth?.opencodeProviders ?? []), ...(options.auth.opencodeProviders ?? [])],
  }
  const providerId = options.providerId ?? provider?.id

  if (auth.key !== undefined) {
    const resolved = resolveSecret(auth.key, env)
    if (resolved) return { key: resolved, origin: "explicit" }
  }

  const envNames = envNamesFor(auth, providerId)
  for (const name of [...new Set(envNames)]) {
    const value = env[name]?.trim()
    if (value) return { key: value, origin: "env", envName: name }
  }

  const opencodeIds = new Set<string>()
  for (const id of auth.opencodeProviders ?? []) {
    if (typeof id === "string" && id.trim()) opencodeIds.add(id.trim())
  }
  if (providerId) opencodeIds.add(providerId)
  for (const alias of provider?.aliases ?? []) opencodeIds.add(alias)

  for (const id of opencodeIds) {
    const info = options.opencode.providers[id]
    const key = resolveSecret(info?.apiKey, env)
    if (key) return { key, origin: "opencode-config", opencodeProvider: id }
  }

  for (const id of opencodeIds) {
    const entry = options.opencode.auth[id]
    const key = resolveSecret(entry?.key ?? entry?.access ?? entry?.token, env)
    if (key) return { key, origin: "opencode-auth", opencodeProvider: id }
  }

  const endpointHost = hostOf(options.endpoint)
  if (endpointHost) {
    for (const [id, info] of Object.entries(options.opencode.providers)) {
      if (!info.apiKey) continue
      if (hostOf(info.baseURL) !== endpointHost) continue
      const key = resolveSecret(info.apiKey, env)
      if (key) return { key, origin: "opencode-host", opencodeProvider: id }
    }
    for (const [id, entry] of Object.entries(options.opencode.auth)) {
      const info = options.opencode.providers[id]
      if (!info || hostOf(info.baseURL) !== endpointHost) continue
      const key = resolveSecret(entry.key ?? entry.access ?? entry.token, env)
      if (key) return { key, origin: "opencode-host", opencodeProvider: id }
    }
  }

  return { origin: "none" }
}
