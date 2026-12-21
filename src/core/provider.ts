import { t } from "./i18n"
import type { AuthConfig, FieldsConfig, ProviderCategory, ProviderDefinition, RawConfig, ResolvedConfig } from "./types"

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

function normalizeAuth(auth: AuthConfig | undefined, providerId: string): AuthConfig {
  const input = auth ?? {}
  const normalized: AuthConfig = {
    type: input.type ?? "bearer",
    name: input.name,
    value: input.value,
    key: input.key,
    env: [...(input.env ?? [])],
    opencodeProviders: [...(input.opencodeProviders ?? [providerId])],
  }
  if (!normalized.env?.length) delete normalized.env
  if (!normalized.opencodeProviders?.length) delete normalized.opencodeProviders
  return normalized
}

function normalizeFields(fields: FieldsConfig): FieldsConfig {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
    throw new Error(t("invalidFields"))
  }
  return { ...fields }
}

export type ProviderDefinitionInput = Omit<ProviderDefinition, "category"> & { category?: ProviderCategory }

/** Validate and normalize a provider definition; provider modules export the result. */
export function defineProvider(definition: ProviderDefinitionInput): ProviderDefinition {
  if (!definition || typeof definition !== "object") throw new Error(t("invalidProvider"))
  const id = typeof definition.id === "string" ? definition.id.trim().toLowerCase() : ""
  if (!ID_PATTERN.test(id)) throw new Error(t("invalidProviderId", { id }))
  const title = typeof definition.title === "string" && definition.title.trim() ? definition.title.trim() : id
  const endpoint = typeof definition.endpoint === "string" ? definition.endpoint.trim() : ""
  if (!isHttpUrl(endpoint)) throw new Error(t("invalidUrl", { url: endpoint || id }))
  const aliases = [
    ...new Set(
      (definition.aliases ?? []).map((alias) => alias.trim().toLowerCase()).filter((alias) => alias && alias !== id),
    ),
  ]
  const category: ProviderCategory =
    definition.category ??
    (definition.fields?.used5h || definition.fields?.used7d || definition.fields?.usedMonth ? "quota" : "balance")
  if (category !== "balance" && category !== "quota") throw new Error(t("invalidProviderCategory", { category }))
  const balanceScale = definition.balanceScale === undefined ? 1 : Number(definition.balanceScale)
  if (!Number.isFinite(balanceScale) || balanceScale <= 0) throw new Error(t("invalidScale"))
  const method = definition.method?.trim() ? definition.method.trim().toUpperCase() : "GET"
  const headers: Record<string, string> = {}
  for (const [name, value] of Object.entries(definition.headers ?? {})) {
    if (typeof value === "string") headers[name] = value
  }
  return {
    ...definition,
    id,
    title,
    description: definition.description?.trim() || undefined,
    category,
    aliases,
    endpoint,
    method,
    headers,
    auth: normalizeAuth(definition.auth, id),
    fields: normalizeFields(definition.fields),
    balanceScale,
    currency: definition.currency ?? "$",
  }
}

export function sourceProviderId(source: RawConfig | undefined): string | undefined {
  if (!source || typeof source !== "object") return undefined
  const id = typeof source.provider === "string" ? source.provider.trim() : ""
  if (id) return id.toLowerCase()
  const preset = typeof source.preset === "string" ? source.preset.trim() : ""
  return preset ? preset.toLowerCase() : undefined
}

export function mergeProviderConfig(provider: ProviderDefinition, source: RawConfig): RawConfig {
  return {
    ...source,
    title: source.title ?? provider.title,
    url: source.url ?? provider.endpoint,
    method: source.method ?? provider.method,
    headers: { ...(provider.headers ?? {}), ...(source.headers ?? {}) },
    auth: { ...(provider.auth ?? {}), ...(source.auth ?? {}) },
    fields: { ...(provider.fields ?? {}), ...(source.fields ?? {}) },
    balanceScale: source.balanceScale ?? provider.balanceScale,
    currency: source.currency ?? provider.currency,
  }
}

export function normalizeSourceConfig(
  raw: RawConfig,
  provider: ProviderDefinition | undefined,
  sourceLabel: string,
): ResolvedConfig {
  const title =
    typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : (provider?.title ?? t("defaultTitle"))
  const url = typeof raw.url === "string" ? raw.url.trim() : ""
  if (!url) throw new Error(t("missingUrl", { source: sourceLabel }))
  if (!isHttpUrl(url)) throw new Error(t("invalidUrl", { url }))

  const auth: AuthConfig = raw.auth && typeof raw.auth === "object" ? { ...raw.auth } : {}
  const authType = auth.type ?? "bearer"
  if (!["bearer", "header", "query", "none"].includes(authType)) {
    throw new Error(t("invalidAuthType", { type: String(authType) }))
  }
  auth.type = authType

  const headers: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw.headers ?? {})) {
    if (typeof value === "string") headers[key] = value
  }

  const scale = raw.balanceScale === undefined ? 1 : Number(raw.balanceScale)
  if (!Number.isFinite(scale) || scale <= 0) throw new Error(t("invalidScale"))

  return {
    providerId: provider?.id,
    title,
    url,
    method: typeof raw.method === "string" && raw.method.trim() ? raw.method.trim().toUpperCase() : "GET",
    headers,
    auth,
    fields: { ...(raw.fields ?? {}) },
    balanceScale: scale,
    currency: typeof raw.currency === "string" ? raw.currency : "$",
  }
}
