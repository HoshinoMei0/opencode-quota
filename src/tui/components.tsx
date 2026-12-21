import { formatAmount, formatBar, formatCountdown, formatPercent, quotaColor } from "../core/format"
import { t } from "../core/i18n"
import type { Colors, Snapshot, SourceState } from "../core/types"

type Theme = any

function resolveColors(theme: Theme): Colors {
  const text = theme?.text
  if (text && typeof text === "object" && "base" in text) {
    const feedback = text.feedback ?? {}
    return {
      text: text.base,
      muted: text.muted ?? text.subdued ?? text.base,
      success: feedback.success?.base ?? feedback.success?.default ?? text.base,
      warning: feedback.warning?.base ?? feedback.warning?.default ?? text.base,
      error: feedback.error?.base ?? feedback.error?.default ?? text.base,
    }
  }
  return {
    text: theme?.text ?? "white",
    muted: theme?.textMuted ?? theme?.text ?? "gray",
    success: theme?.success ?? "green",
    warning: theme?.warning ?? "yellow",
    error: theme?.error ?? "red",
  }
}

function SourcePanel(props: { source: SourceState; theme: Theme }) {
  const colors = resolveColors(props.theme)
  const usage = () => props.source.usage
  const config = () => props.source.config
  const currency = () => config()?.currency ?? "$"
  const title = () => config()?.title ?? props.source.title

  const Row = (row: {
    label: string
    used: number | undefined
    reset: string | undefined
    updatedAt: number | null
  }) => {
    const color = quotaColor(row.used, colors)
    const now = row.updatedAt ?? Date.now()
    return (
      <text>
        <span style={{ fg: colors.muted }}>{row.label.padEnd(5)}</span>
        <span style={{ fg: color }}> {formatBar(row.used)}</span>
        <span style={{ fg: color }}> {formatPercent(row.used).padStart(5)}</span>
        <span style={{ fg: colors.muted }}> {formatCountdown(row.reset, now)}</span>
      </text>
    )
  }

  const show5h = () => usage()?.used5h !== undefined
  const show7d = () => usage()?.used7d !== undefined
  const showMonth = () => usage()?.usedMonth !== undefined
  const showBalance = () => usage()?.balance !== undefined
  const hasAnyRow = () => show5h() || show7d() || showMonth() || showBalance()

  return (
    <box flexDirection="column" flexShrink={0}>
      <text fg={colors.text}>
        <b>{usage()?.plan ? `${title()} · ${usage()!.plan}` : title()}</b>
      </text>
      {usage() ? (
        <box flexDirection="column">
          {show5h() ? (
            <Row label="5h" used={usage()!.used5h} reset={usage()!.resets5h} updatedAt={props.source.updatedAt} />
          ) : null}
          {show7d() ? (
            <Row label="Week" used={usage()!.used7d} reset={usage()!.resets7d} updatedAt={props.source.updatedAt} />
          ) : null}
          {showMonth() ? (
            <Row
              label="Month"
              used={usage()!.usedMonth}
              reset={usage()!.periodEnd}
              updatedAt={props.source.updatedAt}
            />
          ) : null}
          {showBalance() ? (
            <text>
              <span style={{ fg: colors.muted }}>{t("balanceLabel")}</span>
              <span style={{ fg: colors.success }}>{formatAmount(usage()!.balance, currency())}</span>
            </text>
          ) : null}
          {!hasAnyRow() ? <text fg={colors.muted}>{t("noData")}</text> : null}
        </box>
      ) : (
        <text fg={props.source.error ? colors.error : colors.muted}>
          {props.source.error ? t("loadFailed", { error: props.source.error }) : t("loading")}
        </text>
      )}
      {usage() && props.source.error ? <text fg={colors.error}>! {props.source.error}</text> : null}
    </box>
  )
}

export function QuotaPanel(props: { snapshot: Snapshot; theme: Theme }) {
  const colors = resolveColors(props.theme)
  return (
    <box flexDirection="column" flexShrink={0} gap={1}>
      {props.snapshot.sources.length === 0 ? (
        <text fg={colors.muted}>{props.snapshot.loaded ? t("noProviders") : t("loading")}</text>
      ) : (
        props.snapshot.sources.map((source) => <SourcePanel source={source} theme={props.theme} />)
      )}
      <text fg={colors.muted}>{t("commandHint")}</text>
    </box>
  )
}
