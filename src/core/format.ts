import { t } from "./i18n"
import type { Colors, SourceState, Usage } from "./types"

export const BAR_WIDTH = 10

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function remainingPercent(used: number | undefined): number | undefined {
  if (used === undefined) return undefined
  return clamp(100 - used, 0, 100)
}

export function formatPercent(used: number | undefined): string {
  const remaining = remainingPercent(used)
  if (remaining === undefined) return "--"
  if (remaining >= 99.95) return "100%"
  return `${remaining.toFixed(1)}%`
}

export function formatBar(used: number | undefined): string {
  const remaining = remainingPercent(used)
  if (remaining === undefined) return "░".repeat(BAR_WIDTH)
  const filled = Math.round((remaining / 100) * BAR_WIDTH)
  return "█".repeat(filled) + "░".repeat(BAR_WIDTH - filled)
}

export function quotaColor(used: number | undefined, colors: Colors): string {
  const remaining = remainingPercent(used)
  if (remaining === undefined) return colors.muted
  if (remaining <= 10) return colors.error
  if (remaining < 30) return colors.warning
  return colors.success
}

export function parseTime(value: string | undefined): number | undefined {
  if (!value) return undefined
  const numeric = Number(value)
  if (Number.isFinite(numeric) && value.trim() !== "") {
    if (numeric <= 0) return undefined
    return numeric < 1e12 ? numeric * 1000 : numeric
  }
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

export function formatCountdown(iso: string | undefined, now: number): string {
  const target = parseTime(iso)
  if (target === undefined) return "--"
  const remainingMs = target - now
  if (remainingMs <= 0) return "now"

  const totalMinutes = Math.floor(remainingMs / 60_000)
  const days = Math.floor(totalMinutes / (60 * 24))
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
  const minutes = totalMinutes % 60

  if (days > 0) return hours > 0 ? `${days}d${hours}h` : `${days}d`
  if (hours > 0) return minutes > 0 ? `${hours}h${minutes}m` : `${hours}h`
  return `${Math.max(1, minutes)}m`
}

export function formatAmount(amount: number | undefined, currency: string): string {
  if (amount === undefined) return "--"
  return `${currency}${amount.toFixed(2)}`
}

export function usageSummaryBody(usage: Usage | undefined, currency = "$"): string {
  if (!usage) return t("loading")
  const parts = [
    usage.plan,
    usage.used5h !== undefined ? `5h ${formatPercent(usage.used5h)}` : undefined,
    usage.used7d !== undefined ? t("weekSummary", { value: formatPercent(usage.used7d) }) : undefined,
    usage.usedMonth !== undefined ? t("monthSummary", { value: formatPercent(usage.usedMonth) }) : undefined,
    usage.balance !== undefined ? t("balanceSummary", { value: formatAmount(usage.balance, currency) }) : undefined,
  ].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(" · ") : t("noData")
}

export function sourceSummaryBody(source: SourceState): string {
  if (!source.usage) return source.error ? t("loadFailed", { error: source.error }) : t("loading")
  return usageSummaryBody(source.usage, source.config?.currency ?? "$")
}
