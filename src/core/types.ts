export type Lang = "zh" | "en" | "ja"

export type Colors = {
  text: string
  muted: string
  success: string
  warning: string
  error: string
}

export type AuthType = "bearer" | "header" | "query" | "none"

export type AuthConfig = {
  type?: AuthType
  name?: string
  value?: string
  key?: string
  /** Environment variable names used as fallback key sources. */
  env?: string[]
  /** OpenCode provider IDs used as fallback key sources. */
  opencodeProviders?: string[]
}

export type FindSpec = {
  find: string
  where?: Record<string, unknown>
  value: string
  scale?: number
}

export type PercentSpec =
  | string
  | { path: string; scale?: number }
  | { used: string; limit: string }
  | { remaining: string; total: string }
  | FindSpec

export type FieldSpec = PercentSpec | PercentSpec[]

export type TextSpec = string | FindSpec | TextSpec[]

export type AmountSpec = string | AmountSpec[] | { subtract: string; minus: string } | FindSpec

export type FieldsConfig = {
  plan?: TextSpec
  used5h?: FieldSpec
  used7d?: FieldSpec
  usedMonth?: FieldSpec
  resets5h?: TextSpec
  resets7d?: TextSpec
  periodEnd?: TextSpec
  balance?: AmountSpec
}

export type RawConfig = {
  preset?: string
  provider?: string
  title?: string
  url?: string
  method?: string
  headers?: Record<string, string>
  auth?: AuthConfig
  fields?: FieldsConfig
  balanceScale?: number
  currency?: string
}

export type ResolvedConfig = {
  providerId?: string
  title: string
  url: string
  method: string
  headers: Record<string, string>
  auth: AuthConfig
  fields: FieldsConfig
  balanceScale: number
  currency: string
}

export type Usage = {
  plan?: string
  used5h?: number
  used7d?: number
  usedMonth?: number
  resets5h?: string
  resets7d?: string
  periodEnd?: string
  balance?: number
}

export type OpenCodeProviderInfo = {
  id: string
  apiKey?: string
  baseURL?: string
  headers?: Record<string, string>
}

export type OpenCodeAuthEntry = {
  key?: string
  token?: string
  access?: string
}

export type OpenCodeContext = {
  providers: Record<string, OpenCodeProviderInfo>
  auth: Record<string, OpenCodeAuthEntry>
  configPath?: string
  authPath?: string
}

export type ProviderCategory = "balance" | "quota"

export type ProviderParseContext = {
  fields: FieldsConfig
  balanceScale: number
  getPath: (data: any, path: string) => unknown
  resolvePercent: (data: any, spec: FieldSpec | undefined) => number | undefined
  resolveText: (data: any, spec: TextSpec | undefined) => string | undefined
  resolveAmount: (data: any, spec: AmountSpec | undefined) => number | undefined
}

export type ProviderRequestContext = {
  config: ResolvedConfig
  provider: ProviderDefinition
  key?: string
  opencode: OpenCodeContext
}

export type ProviderRequest = {
  url: string
  method?: string
  headers?: Record<string, string>
}

export type ProviderDefinition = {
  id: string
  title: string
  description?: string
  category: ProviderCategory
  aliases?: string[]
  endpoint: string
  method?: string
  headers?: Record<string, string>
  auth?: AuthConfig
  fields: FieldsConfig
  balanceScale?: number
  currency?: string
  /**
   * Optional parse hook. Returning a partial Usage is merged over the default
   * field-based parse result.
   */
  parse?: (data: any, context: ProviderParseContext) => Partial<Usage> | undefined
  /** Optional request hook for providers that need custom URLs or headers. */
  buildRequest?: (context: ProviderRequestContext) => ProviderRequest | Promise<ProviderRequest>
}

export type KeyOrigin = "explicit" | "env" | "opencode-config" | "opencode-auth" | "opencode-host" | "none"

export type KeyResolution = {
  key?: string
  origin: KeyOrigin
  envName?: string
  opencodeProvider?: string
}

export type SourceState = {
  title: string
  config: ResolvedConfig | null
  usage: Usage | null
  error: string | null
  updatedAt: number | null
}

export type Snapshot = {
  sources: SourceState[]
  loaded: boolean
  updatedAt: number | null
}

export type FieldValueState = "filled" | "missing" | "env-unset" | "not-needed"

export type ConfigDocument = {
  file: string
  exists: boolean
  data: any | null
}
