import { homedir } from "node:os"
import path from "node:path"

function xdgDir(envName: "XDG_CONFIG_HOME" | "XDG_DATA_HOME", fallback: string[]): string {
  const value = process.env[envName]
  return value && path.isAbsolute(value) ? value : path.join(homedir(), ...fallback)
}

export function configDir(): string {
  return path.join(xdgDir("XDG_CONFIG_HOME", [".config"]), "opencode")
}

export function dataDir(): string {
  return path.join(xdgDir("XDG_DATA_HOME", [".local", "share"]), "opencode")
}

/** Candidate paths for the plugin config, highest priority first. */
export function quotaConfigCandidates(env: NodeJS.ProcessEnv = process.env): string[] {
  const explicit = env.OPENCODE_QUOTA_CONFIG?.trim()
  return [explicit, path.join(configDir(), "quota.jsonc"), path.join(configDir(), "quota.json")].filter(
    (item): item is string => Boolean(item),
  )
}

/** Candidate paths for OpenCode's own config file. */
export function opencodeConfigCandidates(env: NodeJS.ProcessEnv = process.env): string[] {
  const explicit = env.OPENCODE_CONFIG?.trim()
  return [explicit, path.join(configDir(), "opencode.jsonc"), path.join(configDir(), "opencode.json")].filter(
    (item): item is string => Boolean(item),
  )
}

/** Candidate paths for OpenCode's auth.json files. */
export function opencodeAuthCandidates(): string[] {
  return [path.join(dataDir(), "auth.json"), path.join(configDir(), "auth.json")]
}

export function defaultQuotaConfigPath(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = env.OPENCODE_QUOTA_CONFIG?.trim()
  return explicit || path.join(configDir(), "quota.json")
}
