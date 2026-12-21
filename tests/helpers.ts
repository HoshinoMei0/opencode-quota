import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import type { QuotaUi, SelectOption } from "../src/tui/controller"

export type FakeUiOptions = {
  prompts?: Array<string | undefined>
  selects?: Array<string | undefined>
  alerts?: Array<{ title?: string; message: string }>
}

export function createFakeUi(options: FakeUiOptions = {}) {
  const toasts: Array<{ title?: string; message: string }> = []
  const alerts: Array<{ title?: string; message: string }> = [...(options.alerts ?? [])]
  const promptQueue = [...(options.prompts ?? [])]
  const selectQueue = [...(options.selects ?? [])]
  const promptCalls: Array<{ title: string; placeholder?: string }> = []
  const selectCalls: Array<{ title: string; options: SelectOption[] }> = []

  const ui: QuotaUi = {
    toast(input) {
      toasts.push(input)
    },
    async prompt(input) {
      promptCalls.push(input)
      return promptQueue.shift()
    },
    async select(input) {
      selectCalls.push(input)
      return selectQueue.shift()
    },
    async alert(input) {
      alerts.push(input)
    },
  }
  return { ui, toasts, alerts, promptCalls, selectCalls }
}

export type TempPaths = {
  root: string
  config: string
  data: string
}

export async function withTempPaths<T>(fn: (paths: TempPaths) => Promise<T>): Promise<T> {
  const root = await mkdtemp(path.join(tmpdir(), "opencode-quota-test-"))
  const config = path.join(root, "config", "opencode")
  const data = path.join(root, "data", "opencode")
  await mkdir(config, { recursive: true })
  await mkdir(data, { recursive: true })
  const keys = ["XDG_CONFIG_HOME", "XDG_DATA_HOME", "OPENCODE_QUOTA_CONFIG", "OPENCODE_CONFIG"] as const
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]])) as Record<
    (typeof keys)[number],
    string | undefined
  >
  process.env.XDG_CONFIG_HOME = path.join(root, "config")
  process.env.XDG_DATA_HOME = path.join(root, "data")
  delete process.env.OPENCODE_QUOTA_CONFIG
  delete process.env.OPENCODE_CONFIG
  try {
    return await fn({ root, config, data })
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
    await rm(root, { recursive: true, force: true })
  }
}

export async function writeJson(file: string, data: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify(data), "utf8")
}
