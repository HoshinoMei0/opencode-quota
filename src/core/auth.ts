import type { AuthConfig, ResolvedConfig } from "./types"
import { t } from "./i18n"

export function resolveSecret(value: unknown, env: NodeJS.ProcessEnv = process.env): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const envMatch = /^\{env:([^}]+)\}$/iu.exec(trimmed)
  if (envMatch) return env[envMatch[1]!.trim()]?.trim() || undefined
  return trimmed
}

export function renderTemplate(template: string, key: string | undefined, env: NodeJS.ProcessEnv): string {
  let output = template.replace(/\{env:([^}]+)\}/giu, (_match, name: string) => {
    return env[name.trim()]?.trim() ?? ""
  })
  if (key !== undefined) output = output.replaceAll("{key}", key)
  return output
}

export function applyAuth(
  urlString: string,
  headers: Record<string, string>,
  auth: AuthConfig,
  key: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): { url: string; headers: Record<string, string> } {
  const resultHeaders: Record<string, string> = { Accept: "application/json" }
  for (const [name, value] of Object.entries(headers)) {
    const rendered = renderTemplate(value, key, env)
    if (rendered.trim()) resultHeaders[name] = rendered
  }

  const type = auth.type ?? "bearer"
  if (type === "none") return { url: urlString, headers: resultHeaders }
  if (!key) throw new Error(t("missingKeyError"))

  if (type === "bearer") {
    resultHeaders[auth.name?.trim() || "Authorization"] = renderTemplate(auth.value ?? "Bearer {key}", key, env)
    return { url: urlString, headers: resultHeaders }
  }

  if (type === "header") {
    const name = auth.name?.trim()
    if (!name) throw new Error(t("headerNameRequired"))
    resultHeaders[name] = renderTemplate(auth.value ?? "{key}", key, env)
    return { url: urlString, headers: resultHeaders }
  }

  const name = auth.name?.trim() || "key"
  const url = new URL(urlString)
  url.searchParams.set(name, renderTemplate(auth.value ?? "{key}", key, env))
  return { url: url.toString(), headers: resultHeaders }
}

export function envNamesFor(auth: AuthConfig, providerId?: string): string[] {
  const names = new Set<string>()
  for (const name of auth.env ?? []) {
    if (typeof name === "string" && name.trim()) names.add(name.trim())
  }
  if (providerId) {
    const derived = `${providerId.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_API_KEY`
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(derived)) names.add(derived)
  }
  return [...names]
}

export function missingKeyMessage(config: Pick<ResolvedConfig, "title">): string {
  return t("apiKeyMissing", { title: config.title })
}
