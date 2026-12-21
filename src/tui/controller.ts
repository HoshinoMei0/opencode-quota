import { resolveSecret } from "../core/auth"
import {
  configModulesFromDoc,
  rawSourceKeyStatus,
  rawSourcesFromDoc,
  rawSourceDescription,
  readConfigDocument,
  resolveModulePath,
  saveSources,
} from "../core/config"
import { fetchUsage } from "../core/http"
import { t } from "../core/i18n"
import { resolveKey } from "../core/keys"
import { loadOpenCodeContext } from "../core/opencode"
import { mergeProviderConfig, normalizeSourceConfig, sourceProviderId } from "../core/provider"
import { ProviderRegistry } from "../core/registry"
import { sourceSummaryBody } from "../core/format"
import type {
  ConfigDocument,
  OpenCodeContext,
  ProviderDefinition,
  RawConfig,
  Snapshot,
  SourceState,
} from "../core/types"

export type SelectOption = {
  title: string
  value: string
  description?: string
  category?: string
}

export type QuotaUi = {
  toast(input: { title?: string; message: string }): void
  prompt(input: { title: string; placeholder?: string }): Promise<string | undefined>
  select(input: { title: string; options: SelectOption[] }): Promise<string | undefined>
  alert(input: { title: string; message: string }): Promise<void>
}

export type QuotaControllerOptions = {
  registry?: ProviderRegistry
  ui: QuotaUi
  fetchImpl?: typeof fetch
  loadOpencode?: () => Promise<OpenCodeContext>
  now?: () => number
  env?: NodeJS.ProcessEnv
  requestTimeoutMs?: number
  onSnapshot?: (snapshot: Snapshot) => void
}

const EMPTY_SNAPSHOT: Snapshot = { sources: [], loaded: false, updatedAt: null }

function normalizeCommandArgs(input: unknown): string {
  const raw = typeof input === "string" ? input.trim() : ""
  if (!raw) return ""
  if (raw === "/quota" || raw === "quota") return ""
  if (raw.startsWith("/quota ")) return raw.slice(7).trim()
  if (raw.startsWith("quota ")) return raw.slice(6).trim()
  return raw
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

/** Stateful TUI controller independent from Solid/OpenCode rendering. */
export class QuotaController {
  readonly registry: ProviderRegistry
  private readonly ui: QuotaUi
  private readonly fetchImpl?: typeof fetch
  private readonly loadOpencode: () => Promise<OpenCodeContext>
  private readonly now: () => number
  private readonly env: NodeJS.ProcessEnv
  private readonly requestTimeoutMs: number
  private readonly onSnapshot?: (snapshot: Snapshot) => void
  private snapshot: Snapshot = { ...EMPTY_SNAPSHOT }
  private inFlight: Promise<void> | null = null
  private abortController: AbortController | null = null
  private stopped = false

  constructor(options: QuotaControllerOptions) {
    this.registry = options.registry ?? new ProviderRegistry()
    this.ui = options.ui
    this.fetchImpl = options.fetchImpl
    this.loadOpencode = options.loadOpencode ?? loadOpenCodeContext
    this.now = options.now ?? (() => Date.now())
    this.env = options.env ?? process.env
    this.requestTimeoutMs = options.requestTimeoutMs ?? 15_000
    this.onSnapshot = options.onSnapshot
  }

  getSnapshot(): Snapshot {
    return this.snapshot
  }

  private setSnapshot(next: Snapshot): void {
    this.snapshot = next
    this.onSnapshot?.(next)
  }

  dispose(): void {
    this.stopped = true
    this.abortController?.abort()
  }

  private sourceTitle(raw: RawConfig, index: number): string {
    if (typeof raw.title === "string" && raw.title.trim()) return raw.title.trim()
    const providerId = sourceProviderId(raw)
    if (providerId) {
      const provider = this.registry.resolve(providerId)
      return provider?.title ?? providerId
    }
    return t("fallbackProvider", { index: index + 1 })
  }

  private describeProvider(provider: ProviderDefinition): string {
    const fields = provider.fields
    const kinds: string[] = []
    const windows = [
      fields.used5h ? "5h" : "",
      fields.used7d ? t("kindWeek") : "",
      fields.usedMonth ? t("kindMonth") : "",
    ].filter(Boolean)
    if (windows.length) kinds.push(windows.join("/"))
    if (fields.balance) kinds.push(t("kindBalance"))
    let host = ""
    try {
      host = new URL(provider.endpoint).host
    } catch {
      host = ""
    }
    return `${kinds.join(" + ") || t("custom")}${host ? ` · ${host}` : ""}`
  }

  private async syncProviderModules(doc: ConfigDocument): Promise<void> {
    const specs = configModulesFromDoc(doc.data).map((modulePath) => resolveModulePath(modulePath, doc.file))
    const loaded = new Set(this.registry.loadedModules())
    for (const specifier of loaded) {
      if (!specs.includes(specifier)) this.registry.unloadModule(specifier)
    }
    for (const specifier of specs) {
      if (!this.registry.loadedModules().includes(specifier)) {
        await this.registry.loadModule(specifier)
      }
    }
  }

  private resolveSource(
    raw: RawConfig,
    index: number,
  ): { provider?: ProviderDefinition; config: ReturnType<typeof normalizeSourceConfig> } {
    const providerId = sourceProviderId(raw)
    let provider: ProviderDefinition | undefined
    if (providerId) {
      provider = this.registry.get(providerId)
      if (!provider) throw new Error(t("unknownPreset", { name: providerId }))
    }
    const merged = provider ? mergeProviderConfig(provider, raw) : raw
    const source = providerId ? `preset:${providerId}` : t("itemFallback", { index: index + 1 })
    const config = normalizeSourceConfig(merged, provider, source)
    return { provider, config }
  }

  private async loadEffectiveOpenCode(): Promise<OpenCodeContext> {
    try {
      return await this.loadOpencode()
    } catch {
      return { providers: {}, auth: {} }
    }
  }

  async refresh(manual = false): Promise<void> {
    if (this.stopped) return
    if (this.inFlight) return this.inFlight

    const controller = new AbortController()
    this.abortController = controller
    const timeout = setTimeout(() => controller.abort(), this.requestTimeoutMs)

    const run = (async () => {
      try {
        const doc = await readConfigDocument()
        await this.syncProviderModules(doc)
        const rawSources = doc.exists ? rawSourcesFromDoc(doc.data) : []
        const opencode = await this.loadEffectiveOpenCode()
        const previous = this.snapshot.sources

        const results: SourceState[] = await Promise.all(
          rawSources.map(async (rawSource, index): Promise<SourceState> => {
            const fallbackTitle = this.sourceTitle(rawSource, index)
            const prev = previous[index]
            try {
              const { provider, config } = this.resolveSource(rawSource, index)
              const usage = await fetchUsage(config, {
                provider,
                opencode,
                signal: controller.signal,
                fetchImpl: this.fetchImpl,
                env: this.env,
              })
              return { title: config.title, config, usage, error: null, updatedAt: this.now() }
            } catch (error) {
              const aborted = controller.signal.aborted
              const message = aborted ? t("timeout") : error instanceof Error ? error.message : String(error)
              return {
                title: prev?.config?.title ?? prev?.title ?? fallbackTitle,
                config: prev?.config ?? null,
                usage: prev?.usage ?? null,
                error: message,
                updatedAt: prev?.updatedAt ?? null,
              }
            }
          }),
        )
        if (this.stopped) return
        this.setSnapshot({ sources: results, loaded: true, updatedAt: this.now() })

        if (manual) {
          const failed = results.filter((source) => source.error)
          if (results.length === 0) {
            this.ui.toast({ title: t("refreshEmptyTitle"), message: t("refreshEmptyMsg") })
          } else if (failed.length === 0) {
            const title =
              results.length === 1 ? t("refreshedSingle", { title: results[0]!.title }) : t("refreshedMultiple")
            const message =
              results.length === 1
                ? sourceSummaryBody(results[0]!)
                : results.map((source) => `${source.title}: ${sourceSummaryBody(source)}`).join("\n")
            this.ui.toast({ title, message })
          } else if (failed.length === results.length) {
            const title =
              results.length === 1 && results[0]?.config?.title
                ? t("failedSingle", { title: results[0].config.title })
                : t("failedGeneric")
            const message =
              results.length === 1
                ? (failed[0]!.error ?? t("unknownError"))
                : failed.map((source) => `${source.title}: ${source.error}`).join("\n")
            this.ui.toast({ title, message })
          } else {
            const message = results
              .map((source) =>
                source.error ? `${source.title}: ${source.error}` : `${source.title}: ${sourceSummaryBody(source)}`,
              )
              .join("\n")
            this.ui.toast({ title: t("partialFailed"), message })
          }
        }
      } catch (error) {
        if (this.stopped) return
        const aborted = controller.signal.aborted
        const message = aborted ? t("timeout") : error instanceof Error ? error.message : String(error)
        this.setSnapshot({
          sources: [{ title: t("defaultTitle"), config: null, usage: null, error: message, updatedAt: null }],
          loaded: true,
          updatedAt: this.now(),
        })
        if (manual) this.ui.toast({ title: t("failedGeneric"), message })
      } finally {
        clearTimeout(timeout)
        if (this.abortController === controller) this.abortController = null
        this.inFlight = null
      }
    })()

    this.inFlight = run
    return run
  }

  private async refreshAfterChange(): Promise<void> {
    if (this.inFlight) await this.inFlight.catch(() => {})
    await this.refresh(false)
  }

  private async ask(title: string, placeholder?: string): Promise<string | undefined> {
    const value = await this.ui.prompt({ title, placeholder })
    if (value === undefined || value === null) return undefined
    return String(value).trim()
  }

  private async appendSource(source: RawConfig): Promise<void> {
    const doc = await readConfigDocument()
    const list = rawSourcesFromDoc(doc.data)
    await saveSources(doc.file, doc.data, [...list, source])
  }

  private async addPreset(providerId: string): Promise<void> {
    const provider = this.registry.resolve(providerId)
    if (!provider) {
      this.ui.toast({ title: t("addUnknownTitle"), message: t("addUnknownMsg", { name: providerId }) })
      return
    }
    try {
      const doc = await readConfigDocument()
      const list = rawSourcesFromDoc(doc.data)
      const existingIndex = list.findIndex((source) => {
        const id = sourceProviderId(source)
        if (!id) return false
        return (this.registry.resolve(id)?.id ?? id) === provider.id
      })
      if (existingIndex >= 0) {
        const existing = list[existingIndex]!
        const { config: existingConfig } = this.resolveSource({ ...existing, provider: provider.id }, existingIndex)
        if ((existingConfig.auth.type ?? "bearer") === "none") {
          this.ui.toast({
            title: t("providerExistsTitle"),
            message: t("providerExistsMsg", { title: existingConfig.title }),
          })
          return
        }
        const keyInput = await this.ask(t("updateKeyPrompt", { title: existingConfig.title }), t("keyPlaceholder"))
        if (keyInput === undefined || !keyInput) return
        const updated: RawConfig = {
          ...existing,
          auth: { ...(existing.auth ?? {}), key: keyInput },
        }
        await saveSources(
          doc.file,
          doc.data,
          list.map((item, index) => (index === existingIndex ? updated : item)),
        )
        this.ui.toast({
          title: t("keyUpdatedTitle"),
          message: t("keyUpdatedMsg", { title: existingConfig.title }),
        })
        await this.refreshAfterChange()
        return
      }

      const source: RawConfig = { preset: provider.id }
      const { config } = this.resolveSource(source, list.length)
      if ((config.auth.type ?? "bearer") !== "none") {
        const opencode = await this.loadEffectiveOpenCode()
        const resolution = resolveKey({
          auth: config.auth,
          provider,
          providerId: provider.id,
          endpoint: config.url,
          opencode,
          env: this.env,
        })
        if (!resolution.key) {
          const keyInput = await this.ask(t("presetKeyPrompt", { title: config.title }), t("keyPlaceholder"))
          if (keyInput === undefined) return
          if (keyInput) source.auth = { key: keyInput }
        }
      }
      const headerOverrides: Record<string, string> = {}
      for (const [headerName, template] of Object.entries(config.headers)) {
        const envMatches = [...template.matchAll(/\{env:([^}]+)\}/giu)]
        const unresolved = envMatches.some((match) => !this.env[match[1]!.trim()]?.trim())
        if (template.trim() !== "" && !unresolved) continue
        const value = await this.ask(
          t("headerPrompt", { header: headerName }),
          headerName === "x-org-id" ? "wrk_..." : "",
        )
        if (value === undefined) return
        if (value) headerOverrides[headerName] = value
      }
      if (Object.keys(headerOverrides).length > 0) source.headers = headerOverrides
      await saveSources(doc.file, doc.data, [...list, source])
    } catch (error) {
      this.ui.toast({
        title: t("addFailedTitle"),
        message: error instanceof Error ? error.message : String(error),
      })
      return
    }
    this.ui.toast({
      title: t("addedTitle"),
      message: t("addedMsg", { title: provider.title }),
    })
    await this.refreshAfterChange()
  }

  private async addCustomSource(): Promise<void> {
    const kind = await this.ui.select({
      title: t("customTypeTitle"),
      options: [
        { title: t("balanceOnlyTitle"), value: "balance", description: t("balanceOnlyDesc") },
        { title: t("quotaWindowTitle"), value: "quota", description: t("quotaWindowDesc") },
      ],
    })
    if (kind === undefined || kind === null) return

    const title = await this.ask(t("customNamePrompt"), t("nameExample"))
    if (title === undefined) return
    if (!title) {
      this.ui.toast({ title: t("addFailedTitle"), message: t("nameEmpty") })
      return
    }

    const url = await this.ask(t("urlPrompt"), "https://example.com/api/usage")
    if (url === undefined) return
    if (!isHttpUrl(url)) {
      this.ui.toast({ title: t("addFailedTitle"), message: t("urlInvalid") })
      return
    }

    const keyInput = await this.ask(t("customKeyPrompt"), "{env:MY_API_KEY}")
    if (keyInput === undefined) return
    const auth = keyInput ? { type: "bearer" as const, key: keyInput } : { type: "none" as const }

    const fields: RawConfig["fields"] = {}
    if (kind === "quota") {
      const prompts: Array<["used5h" | "used7d" | "usedMonth", string, string]> = [
        ["used5h", t("used5hPrompt"), "data.used_5h_pct"],
        ["used7d", t("used7dPrompt"), "data.used_7d_pct"],
        ["usedMonth", t("usedMonthPrompt"), "data.used_month_pct"],
      ]
      for (const [field, label, placeholder] of prompts) {
        const value = await this.ask(label, placeholder)
        if (value === undefined) return
        if (value) fields![field] = value
      }
      if (!fields!.used5h && !fields!.used7d && !fields!.usedMonth) {
        this.ui.toast({ title: t("addFailedTitle"), message: t("atLeastOneField") })
        return
      }
    }

    const balancePath = await this.ask(
      kind === "balance" ? t("balancePathPrompt") : t("balancePathOptional"),
      "data.balance",
    )
    if (balancePath === undefined) return

    let currency: string | undefined
    let balanceScale: number | undefined
    if (balancePath) {
      fields!.balance = balancePath
      const currencyInput = await this.ask(t("currencyPrefixPrompt"), "$")
      if (currencyInput === undefined) return
      currency = currencyInput || "$"
      const scaleInput = await this.ask(t("scalePrompt"), "1")
      if (scaleInput === undefined) return
      if (scaleInput) {
        const parsed = Number(scaleInput)
        if (!Number.isFinite(parsed) || parsed <= 0) {
          this.ui.toast({ title: t("addFailedTitle"), message: t("scaleInvalid") })
          return
        }
        balanceScale = parsed
      }
    } else if (kind === "balance") {
      this.ui.toast({ title: t("addFailedTitle"), message: t("balancePathRequired") })
      return
    }

    const source: RawConfig = { title, url, auth, fields }
    if (balanceScale !== undefined) source.balanceScale = balanceScale
    if (currency !== undefined) source.currency = currency

    try {
      await this.appendSource(source)
    } catch (error) {
      this.ui.toast({
        title: t("addFailedTitle"),
        message: error instanceof Error ? error.message : String(error),
      })
      return
    }
    this.ui.toast({ title: t("addedTitle"), message: t("addedMsg", { title }) })
    await this.refreshAfterChange()
  }

  private async handleAdd(arg: string): Promise<void> {
    const query = arg.trim()
    if (query && ["custom", "自定义", "カスタム"].includes(query.toLowerCase())) {
      await this.addCustomSource()
      return
    }
    if (query) {
      const provider = this.registry.resolve(query)
      if (!provider) {
        this.ui.toast({
          title: t("unknownPresetQueryTitle"),
          message: t("unknownPresetQueryMsg", { query }),
        })
        return
      }
      await this.addPreset(provider.id)
      return
    }

    const options: SelectOption[] = this.registry.list().map((provider) => ({
      title: provider.title,
      value: `preset:${provider.id}`,
      description: this.describeProvider(provider),
      category: provider.category === "quota" ? t("categoryQuota") : t("categoryBalance"),
    }))
    options.push({
      title: t("customOptionTitle"),
      value: "custom",
      description: t("customOptionDesc"),
      category: t("categoryCustom"),
    })
    const choice = await this.ui.select({ title: t("addSelectTitle"), options })
    if (choice === undefined || choice === null) return
    if (choice === "custom") {
      await this.addCustomSource()
      return
    }
    const providerId = String(choice).replace(/^preset:/, "")
    await this.addPreset(providerId)
  }

  private async describeSourceKey(raw: RawConfig, opencode: OpenCodeContext): Promise<string> {
    try {
      const { provider, config } = this.resolveSource(raw, 0)
      const authType = config.auth.type ?? "bearer"
      if (authType === "none") return t("keyNotNeeded")
      const resolution = resolveKey({
        auth: config.auth,
        provider,
        providerId: config.providerId,
        endpoint: config.url,
        opencode,
        env: this.env,
      })
      if (!resolution.key) {
        if (raw.auth?.key && !resolveSecret(raw.auth.key, this.env)) return t("keyEnvUnset")
        return t("keyMissing")
      }
      switch (resolution.origin) {
        case "env":
          return t("keyFromEnv", { name: resolution.envName ?? "" })
        case "opencode-config":
          return t("keyFromOpencodeConfig", { id: resolution.opencodeProvider ?? "" })
        case "opencode-auth":
          return t("keyFromOpencodeAuth", { id: resolution.opencodeProvider ?? "" })
        case "opencode-host":
          return t("keyFromOpencodeHost", { id: resolution.opencodeProvider ?? "" })
        default:
          return t("keyFilled")
      }
    } catch {
      return rawSourceKeyStatus(raw)
    }
  }

  private async handleRemove(arg: string): Promise<void> {
    let doc: ConfigDocument
    try {
      doc = await readConfigDocument()
    } catch (error) {
      this.ui.toast({
        title: t("readConfigFailedTitle"),
        message: error instanceof Error ? error.message : String(error),
      })
      return
    }
    const list = rawSourcesFromDoc(doc.data)
    if (list.length === 0) {
      this.ui.toast({ title: t("noRemovableTitle"), message: t("noRemovableMsg") })
      return
    }

    let index = -1
    const query = arg.trim()
    if (!query) {
      const choice = await this.ui.select({
        title: t("removeSelectTitle"),
        options: list.map((raw, itemIndex) => ({
          title: this.sourceTitle(raw, itemIndex),
          value: String(itemIndex),
          description: rawSourceDescription(raw),
        })),
      })
      if (choice === undefined || choice === null) return
      index = Number(choice)
      if (!Number.isInteger(index) || index < 0 || index >= list.length) return
    } else {
      if (/^\d+$/.test(query)) {
        const candidate = Number(query) - 1
        if (candidate >= 0 && candidate < list.length) index = candidate
      }
      if (index < 0) {
        const lower = query.toLowerCase()
        const matchedProvider = this.registry.resolve(query)
        index = list.findIndex((raw, itemIndex) => {
          const providerId = sourceProviderId(raw)
          const title = this.sourceTitle(raw, itemIndex).toLowerCase()
          if (providerId && providerId === lower) return true
          if (providerId && matchedProvider && this.registry.resolve(providerId)?.id === matchedProvider.id) {
            return true
          }
          return title === lower
        })
      }
      if (index < 0) {
        this.ui.toast({ title: t("notFoundTitle"), message: t("notFoundMsg", { query }) })
        return
      }
    }

    const removedTitle = this.sourceTitle(list[index]!, index)
    try {
      await saveSources(
        doc.file,
        doc.data,
        list.filter((_, itemIndex) => itemIndex !== index),
      )
    } catch (error) {
      this.ui.toast({
        title: t("removeFailedTitle"),
        message: error instanceof Error ? error.message : String(error),
      })
      return
    }
    this.ui.toast({ title: t("removedTitle"), message: removedTitle })
    await this.refreshAfterChange()
  }

  private async handleList(): Promise<void> {
    try {
      const doc = await readConfigDocument()
      const list = rawSourcesFromDoc(doc.data)
      let message: string
      if (!doc.exists || list.length === 0) {
        message = [
          t("listEmptyLine1"),
          t("listEmptyLine2"),
          "",
          `${t("configFileLabel")}${doc.file}${doc.exists ? "" : t("listCreatedSuffix")}`,
        ].join("\n")
      } else {
        const opencode = await this.loadEffectiveOpenCode()
        const lines: string[] = [t("listConfiguredTitle")]
        for (let index = 0; index < list.length; index++) {
          const raw = list[index]!
          const status = await this.describeSourceKey(raw, opencode)
          lines.push(`${index + 1}. ${this.sourceTitle(raw, index)} (${rawSourceDescription(raw)} · ${status})`)
        }
        lines.push("", `${t("configFileLabel")}${doc.file}`)
        message = lines.join("\n")
      }
      await this.ui.alert({ title: t("listAlertTitle"), message })
    } catch (error) {
      this.ui.toast({
        title: t("readConfigFailedTitle"),
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  private async showHelp(): Promise<void> {
    await this.ui.alert({ title: t("helpTitle"), message: t("helpText") })
  }

  async runCommand(input?: string): Promise<void> {
    const args = normalizeCommandArgs(input)
    if (!args) {
      await this.refresh(true)
      return
    }
    const [sub, ...rest] = args.split(/\s+/)
    const restText = rest.join(" ")
    switch (sub!.toLowerCase()) {
      case "add":
        await this.handleAdd(restText)
        break
      case "remove":
      case "rm":
      case "delete":
      case "del":
        await this.handleRemove(restText)
        break
      case "list":
      case "ls":
        await this.handleList()
        break
      case "refresh":
        await this.refresh(true)
        break
      case "help":
        await this.showHelp()
        break
      default:
        await this.ui.alert({
          title: t("unknownCmdTitle"),
          message: t("unknownCmdMsg", { sub: sub! }),
        })
        break
    }
  }
}
