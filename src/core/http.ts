import { applyAuth, missingKeyMessage } from "./auth"
import { createParseContext, parseFields } from "./fields"
import { t } from "./i18n"
import { resolveKey } from "./keys"
import type { OpenCodeContext, ProviderDefinition, ResolvedConfig, Usage } from "./types"

function mergeUsage(base: Usage, patch: Partial<Usage> | undefined): Usage {
  if (!patch) return base
  const merged: Usage = { ...base }
  for (const key of Object.keys(patch) as Array<keyof Usage>) {
    if (patch[key] !== undefined) (merged as any)[key] = patch[key]
  }
  return merged
}

export type FetchUsageOptions = {
  provider?: ProviderDefinition
  opencode: OpenCodeContext
  signal: AbortSignal
  fetchImpl?: typeof fetch
  env?: NodeJS.ProcessEnv
}

/** Fetch and parse usage for a resolved source config. */
export async function fetchUsage(config: ResolvedConfig, options: FetchUsageOptions): Promise<Usage> {
  const env = options.env ?? process.env
  const authType = config.auth.type ?? "bearer"
  const resolution =
    authType === "none"
      ? { origin: "none" as const }
      : resolveKey({
          auth: config.auth,
          provider: options.provider,
          providerId: config.providerId,
          endpoint: config.url,
          opencode: options.opencode,
          env,
        })
  if (authType !== "none" && !resolution.key) throw new Error(missingKeyMessage(config))

  const request: { url: string; method?: string; headers?: Record<string, string> } = options.provider?.buildRequest
    ? await options.provider.buildRequest({
        config,
        provider: options.provider,
        key: resolution.key,
        opencode: options.opencode,
      })
    : applyAuth(config.url, config.headers, config.auth, resolution.key, env)

  const fetchImpl = options.fetchImpl ?? fetch
  const response = await fetchImpl(request.url, {
    method: request.method ?? config.method,
    headers: request.headers,
    signal: options.signal,
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)

  let data: any
  try {
    data = await response.json()
  } catch {
    throw new Error(t("invalidJson"))
  }
  if (!data || typeof data !== "object") throw new Error(t("badResponse"))

  const base = parseFields(data, config.fields, config.balanceScale)
  if (!options.provider?.parse) return base
  const patch = options.provider.parse(data, createParseContext(config.fields, config.balanceScale))
  return mergeUsage(base, patch)
}
