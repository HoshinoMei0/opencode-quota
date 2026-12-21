import type { AmountSpec, FieldSpec, FieldsConfig, FindSpec, ProviderParseContext, TextSpec, Usage } from "./types"

export function finiteNumber(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined
  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return undefined
    const numeric = trimmed.endsWith("%") ? trimmed.slice(0, -1).trim() : trimmed
    if (!numeric) return undefined
    const parsed = Number(numeric)
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

export function percentFromParts(used: unknown, limit: unknown): number | undefined {
  const c = finiteNumber(used)
  const l = finiteNumber(limit)
  if (c === undefined || l === undefined || l <= 0) return undefined
  return (c / l) * 100
}

/** Read a dot/bracket path from nested JSON data. */
export function getPath(data: any, fieldPath: string): unknown {
  const tokens = fieldPath.match(/\[(\d+)\]|([^.[\]]+)/g)
  if (!tokens) return undefined
  let current: any = data
  for (const rawToken of tokens) {
    if (current === null || current === undefined) return undefined
    const token = rawToken.startsWith("[") && rawToken.endsWith("]") ? rawToken.slice(1, -1) : rawToken
    if (Array.isArray(current)) {
      const index = Number(token)
      if (!Number.isInteger(index)) return undefined
      current = current[index]
    } else if (typeof current === "object") {
      current = current[token]
    } else {
      return undefined
    }
  }
  return current
}

function matchesExpected(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) return expected.some((item) => matchesExpected(actual, item))
  if (actual === expected) return true
  if (actual === null || actual === undefined) return false
  return String(actual) === String(expected)
}

export function findItem(data: any, spec: FindSpec): any {
  const list = getPath(data, spec.find)
  if (!Array.isArray(list)) return undefined
  const conditions = spec.where ?? {}
  for (const item of list) {
    if (!item || typeof item !== "object") continue
    let matched = true
    for (const [key, expected] of Object.entries(conditions)) {
      if (!matchesExpected(getPath(item, key), expected)) {
        matched = false
        break
      }
    }
    if (matched) return item
  }
  return undefined
}

function textFromValue(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim()
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  return undefined
}

export function resolveText(data: any, spec: TextSpec | undefined): string | undefined {
  if (spec === undefined || spec === null) return undefined
  if (Array.isArray(spec)) {
    for (const item of spec) {
      const value = resolveText(data, item)
      if (value !== undefined) return value
    }
    return undefined
  }
  if (typeof spec === "string") return textFromValue(getPath(data, spec))
  if (typeof spec === "object" && "find" in spec) {
    const item = findItem(data, spec)
    if (!item) return undefined
    return textFromValue(getPath(item, spec.value))
  }
  return undefined
}

export function resolvePercent(data: any, spec: FieldSpec | undefined): number | undefined {
  if (!spec) return undefined
  const specs = Array.isArray(spec) ? spec : [spec]
  for (const item of specs) {
    let value: number | undefined
    if (typeof item === "string") {
      value = finiteNumber(getPath(data, item))
    } else if (item && typeof item === "object") {
      if ("find" in item) {
        const hit = findItem(data, item)
        if (hit) {
          value = finiteNumber(getPath(hit, item.value))
          if (value !== undefined && item.scale !== undefined) value *= item.scale
        }
      } else if ("path" in item) {
        value = finiteNumber(getPath(data, item.path))
        if (value !== undefined && item.scale !== undefined) value *= item.scale
      } else if ("used" in item && "limit" in item) {
        value = percentFromParts(getPath(data, item.used), getPath(data, item.limit))
      } else if ("remaining" in item && "total" in item) {
        const remaining = finiteNumber(getPath(data, item.remaining))
        const total = finiteNumber(getPath(data, item.total))
        if (remaining !== undefined && total !== undefined && total > 0) {
          value = (1 - remaining / total) * 100
        }
      }
    }
    if (value !== undefined && Number.isFinite(value)) return value
  }
  return undefined
}

export function resolveAmount(data: any, spec: AmountSpec | undefined): number | undefined {
  if (!spec) return undefined
  if (Array.isArray(spec)) {
    for (const item of spec) {
      const value = resolveAmount(data, item)
      if (value !== undefined) return value
    }
    return undefined
  }
  if (typeof spec === "string") return finiteNumber(getPath(data, spec))
  if (typeof spec === "object" && "subtract" in spec) {
    const total = finiteNumber(getPath(data, spec.subtract))
    const used = finiteNumber(getPath(data, spec.minus))
    if (total !== undefined && used !== undefined) return total - used
    return undefined
  }
  if (typeof spec === "object" && "find" in spec) {
    const hit = findItem(data, spec)
    if (!hit) return undefined
    let value = finiteNumber(getPath(hit, spec.value))
    if (value !== undefined && spec.scale !== undefined) value *= spec.scale
    return value
  }
  return undefined
}

export function parseFields(data: any, fields: FieldsConfig, balanceScale = 1): Usage {
  const rawBalance = resolveAmount(data, fields.balance)
  return {
    plan: resolveText(data, fields.plan),
    used5h: resolvePercent(data, fields.used5h),
    used7d: resolvePercent(data, fields.used7d),
    usedMonth: resolvePercent(data, fields.usedMonth),
    resets5h: resolveText(data, fields.resets5h),
    resets7d: resolveText(data, fields.resets7d),
    periodEnd: resolveText(data, fields.periodEnd),
    balance: rawBalance === undefined ? undefined : rawBalance / balanceScale,
  }
}

export function createParseContext(fields: FieldsConfig, balanceScale: number): ProviderParseContext {
  return { fields, balanceScale, getPath, resolvePercent, resolveText, resolveAmount }
}
