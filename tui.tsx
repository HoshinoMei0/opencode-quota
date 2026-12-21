import { Plugin } from "@opencode/plugin/tui"
import { createSignal } from "solid-js"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import path from "node:path"

const REFRESH_INTERVAL_MS = 60_000
const REQUEST_TIMEOUT_MS = 15_000
const BAR_WIDTH = 10

type FindSpec = {
  find: string
  where?: Record<string, unknown>
  value: string
  scale?: number
}

type PercentSpec =
  | string
  | { path: string; scale?: number }
  | { used: string; limit: string }
  | { remaining: string; total: string }
  | FindSpec

type FieldSpec = PercentSpec | PercentSpec[]

type TextSpec = string | FindSpec | TextSpec[]

type AmountSpec = string | AmountSpec[] | { subtract: string; minus: string } | FindSpec

type FieldsConfig = {
  plan?: TextSpec
  used5h?: FieldSpec
  used7d?: FieldSpec
  usedMonth?: FieldSpec
  resets5h?: TextSpec
  resets7d?: TextSpec
  periodEnd?: TextSpec
  balance?: AmountSpec
}

type AuthType = "bearer" | "header" | "query" | "none"

type AuthConfig = {
  type?: AuthType
  name?: string
  value?: string
  key?: string
}

type RawConfig = {
  preset?: string
  title?: string
  url?: string
  method?: string
  headers?: Record<string, string>
  auth?: AuthConfig
  fields?: FieldsConfig
  balanceScale?: number
  currency?: string
}

type QuotaConfig = {
  title: string
  url: string
  method: string
  headers: Record<string, string>
  auth: AuthConfig
  fields: FieldsConfig
  balanceScale: number
  currency: string
}

type Usage = {
  plan?: string
  used5h?: number
  used7d?: number
  usedMonth?: number
  resets5h?: string
  resets7d?: string
  periodEnd?: string
  balance?: number
}

type SourceState = {
  title: string
  config: QuotaConfig | null
  usage: Usage | null
  error: string | null
  updatedAt: number | null
}

type Snapshot = {
  sources: SourceState[]
  loaded: boolean
  updatedAt: number | null
}

type Theme = any

type Colors = {
  text: string
  muted: string
  success: string
  warning: string
  error: string
}

type Lang = "zh" | "en" | "ja"

let UI_LANG: Lang = "zh"

function normalizeLang(value: unknown): Lang | undefined {
  if (typeof value !== "string") return undefined
  const v = value.trim().toLowerCase()
  if (!v) return undefined
  if (v.startsWith("zh") || v === "cn" || v === "chinese") return "zh"
  if (v.startsWith("ja") || v === "jp" || v === "japanese") return "ja"
  if (v.startsWith("en") || v === "english") return "en"
  return undefined
}

function detectLanguage(options: any): Lang {
  const fromOptions = normalizeLang(options?.language)
  if (fromOptions) return fromOptions
  const fromEnv = normalizeLang(process.env.OPENCODE_QUOTA_LANG)
  if (fromEnv) return fromEnv
  const locale = (process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || "").toLowerCase()
  if (locale.startsWith("zh")) return "zh"
  if (locale.startsWith("ja")) return "ja"
  if (locale.startsWith("en")) return "en"
  return "en"
}

const I18N: Record<Lang, Record<string, string>> = {
  zh: {
    readError: "无法读取 {file}: {error}",
    parseError: "配置文件解析失败 {file}: {error}",
    formatError: "配置文件格式错误 {file}",
    fallbackProvider: "服务商 #{index}",
    unknown: "未知",
    custom: "自定义",
    keyMissing: "密钥未填写",
    keyNotNeeded: "无需密钥",
    keyFilled: "密钥已填写",
    keyEnvUnset: "密钥未填写（{env:...} 变量未设置）",
    kindWeek: "周",
    kindMonth: "月",
    kindBalance: "余额",
    unknownPreset: "未知 preset: {name}",
    itemFallback: "第 {index} 项",
    defaultTitle: "额度",
    missingUrl: "未配置额度接口 url（{source}）",
    invalidUrl: "url 无效: {url}",
    invalidAuthType: "未知 auth.type: {type}",
    invalidScale: "balanceScale 必须是正数",
    missingKeyError: "缺少 API Key",
    headerNameRequired: "auth.type 为 header 时必须配置 auth.name",
    apiKeyMissing: "未配置 {title} API Key，使用 /quota add 填写",
    invalidJson: "响应不是有效的 JSON",
    badResponse: "响应格式异常",
    balanceLabel: "余额 ",
    noData: "暂无可显示的额度数据",
    loadFailed: "加载失败：{error}",
    loading: "额度加载中…",
    noProviders: "未添加服务商，输入 /quota add 添加",
    commandHint: "/quota help 查看命令（/quota-add · /quota-remove · /quota-list）",
    timeout: "请求超时",
    unknownError: "未知错误",
    refreshEmptyTitle: "额度",
    refreshEmptyMsg: "未添加服务商，使用 /quota add 添加",
    refreshedSingle: "{title} 额度已刷新",
    refreshedMultiple: "额度已刷新",
    failedSingle: "{title} 额度刷新失败",
    failedGeneric: "额度刷新失败",
    partialFailed: "额度刷新部分失败",
    weekSummary: "周 {value}",
    monthSummary: "月 {value}",
    balanceSummary: "余额 {value}",
    addUnknownTitle: "未知服务商",
    addUnknownMsg: "没有名为 {name} 的内置 preset",
    providerExistsTitle: "服务商已存在",
    providerExistsMsg: "{title} 已经在额度列表里了",
    updateKeyPrompt: "更新 {title} 的 API Key（输入新 Key，留空取消）",
    keyPlaceholder: "直接填 Key 或 {env:变量名}",
    keyUpdatedTitle: "已更新密钥",
    keyUpdatedMsg: "{title} 的 API Key 已更新",
    presetKeyPrompt: "内置已配好 {title} 的额度接口，请填写 API Key（可直接填 key，或 {env:变量名}；留空稍后填写）",
    headerPrompt: "请输入请求头 {header}（留空跳过）",
    addFailedTitle: "添加失败",
    addedTitle: "已添加服务商",
    addedMsg: "{title} 已添加",
    customTypeTitle: "自定义服务商类型",
    balanceOnlyTitle: "仅余额",
    balanceOnlyDesc: "适合按量付费 / 直购余额接口",
    quotaWindowTitle: "额度窗口",
    quotaWindowDesc: "适合 5 小时 / 周 / 月套餐额度接口",
    customNamePrompt: "服务商名称",
    nameExample: "例如：我的中转站",
    nameEmpty: "服务商名称不能为空",
    urlPrompt: "额度接口 URL",
    urlInvalid: "URL 无效，需要 http:// 或 https:// 开头",
    customKeyPrompt: "API Key（可直接填 key，或 {env:变量名}；留空则无认证）",
    used5hPrompt: "5 小时已用百分比字段路径（0-100，留空跳过）",
    used7dPrompt: "周已用百分比字段路径（0-100，留空跳过）",
    usedMonthPrompt: "月已用百分比字段路径（0-100，留空跳过）",
    atLeastOneField: "至少填写一个额度字段路径",
    balancePathPrompt: "余额字段路径",
    balancePathOptional: "余额字段路径（可选，留空跳过）",
    currencyPrefixPrompt: "金额前缀（默认 $）",
    scalePrompt: "金额除数（默认 1；接口以 1/10000 为单位则填 10000）",
    scaleInvalid: "金额除数无效",
    balancePathRequired: "余额字段路径不能为空",
    addSelectTitle: "添加额度服务商",
    categoryQuota: "套餐 / 额度窗口",
    categoryBalance: "余额查询",
    categoryCustom: "自定义",
    customOptionTitle: "自定义服务商…",
    customOptionDesc: "按步骤填写名称、URL 和字段路径，无需手动编辑配置",
    unknownPresetQueryTitle: "未知服务商",
    unknownPresetQueryMsg: "没有名为 {query} 的 preset，可用 /quota add 选择，或 /quota add custom",
    readConfigFailedTitle: "读取配置失败",
    noRemovableTitle: "没有可移除的服务商",
    noRemovableMsg: "当前没有配置任何服务商",
    removeSelectTitle: "移除额度服务商",
    notFoundTitle: "未找到服务商",
    notFoundMsg: "没有匹配 {query} 的已添加服务商",
    removeFailedTitle: "移除失败",
    removedTitle: "已移除服务商",
    listEmptyLine1: "当前没有配置任何额度服务商。",
    listEmptyLine2: "使用 /quota add 添加（例如 /quota add openkodo、/quota add deepseek，或 /quota add custom）。",
    configFileLabel: "配置文件：",
    listCreatedSuffix: "（尚未创建）",
    listConfiguredTitle: "已配置的额度服务商：",
    listAlertTitle: "已配置的额度服务商",
    helpTitle: "额度插件命令",
    helpText: [
      "/quota                    刷新额度",
      "/quota add [preset|名称]  选择 / 直接添加服务商（快捷命令：/quota-add）",
      "/quota add custom         交互式添加自定义服务商（快捷命令：/quota-add custom）",
      "/quota remove [序号|名称] 选择 / 直接移除服务商（快捷命令：/quota-remove）",
      "/quota list               查看已配置的服务商（快捷命令：/quota-list）",
      "/quota refresh            刷新额度（快捷命令：/quota-refresh）",
      "/quota help               查看本帮助（快捷命令：/quota-help）",
      "",
      "在输入框输入 /quota 会看到 /quota-add、/quota-remove、/quota-list 等补全提示",
      "示例：/quota add deepseek、/quota remove 1、/quota add custom",
    ].join("\n"),
    unknownCmdTitle: "未知命令",
    unknownCmdMsg: "没有 /quota {sub} 这个子命令。\n可用：/quota、/quota add、/quota remove、/quota list",
    operationFailed: "操作失败",
    cmdGroup: "额度",
    cmdQuotaTitle: "额度：/quota [add | remove | list | help]",
    cmdAddTitle: "添加额度服务商",
    cmdRemoveTitle: "移除额度服务商",
    cmdListTitle: "查看已添加的额度服务商",
    cmdRefreshTitle: "刷新额度",
    cmdHelpTitle: "额度插件命令帮助",
  },
  en: {
    readError: "Cannot read {file}: {error}",
    parseError: "Failed to parse config {file}: {error}",
    formatError: "Invalid config file format: {file}",
    fallbackProvider: "Provider #{index}",
    unknown: "Unknown",
    custom: "Custom",
    keyMissing: "key not set",
    keyNotNeeded: "no key needed",
    keyFilled: "key set",
    keyEnvUnset: "key not set ({env:...} variable is unset)",
    kindWeek: "W",
    kindMonth: "M",
    kindBalance: "Balance",
    unknownPreset: "Unknown preset: {name}",
    itemFallback: "item {index}",
    defaultTitle: "Quota",
    missingUrl: "No quota endpoint url configured ({source})",
    invalidUrl: "Invalid url: {url}",
    invalidAuthType: "Unknown auth.type: {type}",
    invalidScale: "balanceScale must be a positive number",
    missingKeyError: "Missing API Key",
    headerNameRequired: "auth.name is required when auth.type is header",
    apiKeyMissing: "No API key configured for {title}. Use /quota add to enter it.",
    invalidJson: "Response is not valid JSON",
    badResponse: "Unexpected response format",
    balanceLabel: "Balance ",
    noData: "No quota data available",
    loadFailed: "Load failed: {error}",
    loading: "Loading quota…",
    noProviders: "No providers added. Use /quota add to add one.",
    commandHint: "/quota help for commands (/quota-add · /quota-remove · /quota-list)",
    timeout: "Request timed out",
    unknownError: "Unknown error",
    refreshEmptyTitle: "Quota",
    refreshEmptyMsg: "No providers added. Use /quota add.",
    refreshedSingle: "{title} quota refreshed",
    refreshedMultiple: "Quota refreshed",
    failedSingle: "{title} quota refresh failed",
    failedGeneric: "Quota refresh failed",
    partialFailed: "Quota refresh partially failed",
    weekSummary: "Week {value}",
    monthSummary: "Month {value}",
    balanceSummary: "Balance {value}",
    addUnknownTitle: "Unknown provider",
    addUnknownMsg: "No built-in preset named {name}",
    providerExistsTitle: "Provider already exists",
    providerExistsMsg: "{title} is already in the quota list",
    updateKeyPrompt: "Update the API key for {title} (enter a new key, leave empty to cancel)",
    keyPlaceholder: "Enter key or {env:VAR_NAME}",
    keyUpdatedTitle: "Key updated",
    keyUpdatedMsg: "API key for {title} updated",
    presetKeyPrompt: "{title} is preconfigured. Enter its API Key (key or {env:VAR_NAME}; leave empty to set later)",
    headerPrompt: "Enter request header {header} (leave empty to skip)",
    addFailedTitle: "Add failed",
    addedTitle: "Provider added",
    addedMsg: "{title} added",
    customTypeTitle: "Custom provider type",
    balanceOnlyTitle: "Balance only",
    balanceOnlyDesc: "For pay-as-you-go / top-up balance endpoints",
    quotaWindowTitle: "Quota windows",
    quotaWindowDesc: "For 5h / weekly / monthly subscription quota endpoints",
    customNamePrompt: "Provider name",
    nameExample: "e.g. My Relay",
    nameEmpty: "Provider name cannot be empty",
    urlPrompt: "Quota endpoint URL",
    urlInvalid: "Invalid URL: must start with http:// or https://",
    customKeyPrompt: "API Key (enter key or {env:VAR_NAME}; leave empty for no auth)",
    used5hPrompt: "5-hour used-percent field path (0-100, leave empty to skip)",
    used7dPrompt: "Weekly used-percent field path (0-100, leave empty to skip)",
    usedMonthPrompt: "Monthly used-percent field path (0-100, leave empty to skip)",
    atLeastOneField: "Enter at least one quota field path",
    balancePathPrompt: "Balance field path",
    balancePathOptional: "Balance field path (optional, leave empty to skip)",
    currencyPrefixPrompt: "Currency prefix (default $)",
    scalePrompt: "Balance divisor (default 1; use 10000 for 1/10000 units)",
    scaleInvalid: "Invalid balance divisor",
    balancePathRequired: "Balance field path cannot be empty",
    addSelectTitle: "Add quota provider",
    categoryQuota: "Plans / quota windows",
    categoryBalance: "Balance queries",
    categoryCustom: "Custom",
    customOptionTitle: "Custom provider…",
    customOptionDesc: "Step-by-step name, URL and field paths; no manual config editing",
    unknownPresetQueryTitle: "Unknown provider",
    unknownPresetQueryMsg: "No preset named {query}. Use /quota add to choose, or /quota add custom",
    readConfigFailedTitle: "Failed to read config",
    noRemovableTitle: "No providers to remove",
    noRemovableMsg: "No providers are configured",
    removeSelectTitle: "Remove quota provider",
    notFoundTitle: "Provider not found",
    notFoundMsg: "No added provider matches {query}",
    removeFailedTitle: "Remove failed",
    removedTitle: "Provider removed",
    listEmptyLine1: "No quota providers configured.",
    listEmptyLine2: "Use /quota add (e.g. /quota add openkodo, /quota add deepseek, or /quota add custom).",
    configFileLabel: "Config file: ",
    listCreatedSuffix: " (not created yet)",
    listConfiguredTitle: "Configured quota providers:",
    listAlertTitle: "Configured quota providers",
    helpTitle: "Quota plugin commands",
    helpText: [
      "/quota                    Refresh quota",
      "/quota add [preset|name] Choose / directly add a provider (shortcut: /quota-add)",
      "/quota add custom         Interactive custom provider wizard (shortcut: /quota-add custom)",
      "/quota remove [index|name] Choose / directly remove a provider (shortcut: /quota-remove)",
      "/quota list               List configured providers (shortcut: /quota-list)",
      "/quota refresh            Refresh quota (shortcut: /quota-refresh)",
      "/quota help               Show this help (shortcut: /quota-help)",
      "",
      "Typing /quota in the input box shows /quota-add, /quota-remove, /quota-list completion hints",
      "Examples: /quota add deepseek, /quota remove 1, /quota add custom",
    ].join("\n"),
    unknownCmdTitle: "Unknown command",
    unknownCmdMsg: "No subcommand /quota {sub}.\nAvailable: /quota, /quota add, /quota remove, /quota list",
    operationFailed: "Operation failed",
    cmdGroup: "Quota",
    cmdQuotaTitle: "Quota: /quota [add | remove | list | help]",
    cmdAddTitle: "Add quota provider",
    cmdRemoveTitle: "Remove quota provider",
    cmdListTitle: "List quota providers",
    cmdRefreshTitle: "Refresh quota",
    cmdHelpTitle: "Quota plugin command help",
  },
  ja: {
    readError: "{file} を読み込めません: {error}",
    parseError: "設定ファイルの解析に失敗 {file}: {error}",
    formatError: "設定ファイルの形式が不正です: {file}",
    fallbackProvider: "プロバイダー #{index}",
    unknown: "不明",
    custom: "カスタム",
    keyMissing: "キー未入力",
    keyNotNeeded: "キー不要",
    keyFilled: "キー入力済み",
    keyEnvUnset: "キー未入力（{env:...} 変数が未設定）",
    kindWeek: "週",
    kindMonth: "月",
    kindBalance: "残高",
    unknownPreset: "不明な preset: {name}",
    itemFallback: "{index} 番目",
    defaultTitle: "クォータ",
    missingUrl: "クォータ API の url が未設定です（{source}）",
    invalidUrl: "url が無効です: {url}",
    invalidAuthType: "不明な auth.type: {type}",
    invalidScale: "balanceScale は正の数である必要があります",
    missingKeyError: "API Key がありません",
    headerNameRequired: "auth.type が header の場合は auth.name が必要です",
    apiKeyMissing: "{title} の API Key が未設定です。/quota add で入力してください。",
    invalidJson: "レスポンスが有効な JSON ではありません",
    badResponse: "レスポンス形式が不正です",
    balanceLabel: "残高 ",
    noData: "表示できるクォータデータがありません",
    loadFailed: "読み込み失敗：{error}",
    loading: "クォータを読み込み中…",
    noProviders: "プロバイダーがありません。/quota add で追加してください。",
    commandHint: "/quota help でコマンド表示（/quota-add · /quota-remove · /quota-list）",
    timeout: "リクエストがタイムアウトしました",
    unknownError: "不明なエラー",
    refreshEmptyTitle: "クォータ",
    refreshEmptyMsg: "プロバイダーがありません。/quota add で追加してください。",
    refreshedSingle: "{title} のクォータを更新しました",
    refreshedMultiple: "クォータを更新しました",
    failedSingle: "{title} のクォータ更新に失敗しました",
    failedGeneric: "クォータの更新に失敗しました",
    partialFailed: "クォータの一部更新に失敗しました",
    weekSummary: "週 {value}",
    monthSummary: "月 {value}",
    balanceSummary: "残高 {value}",
    addUnknownTitle: "不明なプロバイダー",
    addUnknownMsg: "{name} という内蔵 preset はありません",
    providerExistsTitle: "プロバイダーは既に存在します",
    providerExistsMsg: "{title} は既にクォータ一覧にあります",
    updateKeyPrompt: "{title} の API Key を更新（新しい Key を入力、空欄でキャンセル）",
    keyPlaceholder: "Key または {env:変数名} を入力",
    keyUpdatedTitle: "キーを更新しました",
    keyUpdatedMsg: "{title} の API Key を更新しました",
    presetKeyPrompt: "{title} は設定済みです。API Key を入力してください（Key または {env:変数名}、空欄なら後で設定）",
    headerPrompt: "リクエストヘッダー {header} を入力（空欄でスキップ）",
    addFailedTitle: "追加に失敗しました",
    addedTitle: "プロバイダーを追加しました",
    addedMsg: "{title} を追加しました",
    customTypeTitle: "カスタムプロバイダーの種類",
    balanceOnlyTitle: "残高のみ",
    balanceOnlyDesc: "従量課金 / 残高購入の残高 API 向け",
    quotaWindowTitle: "クォータウィンドウ",
    quotaWindowDesc: "5 時間 / 週 / 月のサブスクリプションクォータ API 向け",
    customNamePrompt: "プロバイダー名",
    nameExample: "例：My Relay",
    nameEmpty: "プロバイダー名は空にできません",
    urlPrompt: "クォータ API の URL",
    urlInvalid: "URL が無効です。http:// または https:// で始めてください",
    customKeyPrompt: "API Key（Key または {env:変数名}、空欄なら認証なし）",
    used5hPrompt: "5 時間の使用済み％フィールドパス（0-100、空欄でスキップ）",
    used7dPrompt: "週の使用済み％フィールドパス（0-100、空欄でスキップ）",
    usedMonthPrompt: "月の使用済み％フィールドパス（0-100、空欄でスキップ）",
    atLeastOneField: "クォータフィールドパスを少なくとも 1 つ入力してください",
    balancePathPrompt: "残高フィールドパス",
    balancePathOptional: "残高フィールドパス（任意、空欄でスキップ）",
    currencyPrefixPrompt: "通貨プレフィックス（既定 $）",
    scalePrompt: "残高除数（既定 1、1/10000 単位なら 10000）",
    scaleInvalid: "残高除数が無効です",
    balancePathRequired: "残高フィールドパスは空にできません",
    addSelectTitle: "クォータプロバイダーを追加",
    categoryQuota: "プラン / クォータウィンドウ",
    categoryBalance: "残高照会",
    categoryCustom: "カスタム",
    customOptionTitle: "カスタムプロバイダー…",
    customOptionDesc: "名前、URL、フィールドパスを順に入力。設定編集不要",
    unknownPresetQueryTitle: "不明なプロバイダー",
    unknownPresetQueryMsg: "{query} という preset はありません。/quota add で選択するか、/quota add custom を使ってください",
    readConfigFailedTitle: "設定の読み込みに失敗しました",
    noRemovableTitle: "削除できるプロバイダーがありません",
    noRemovableMsg: "プロバイダーが設定されていません",
    removeSelectTitle: "クォータプロバイダーを削除",
    notFoundTitle: "プロバイダーが見つかりません",
    notFoundMsg: "{query} に一致する追加済みプロバイダーはありません",
    removeFailedTitle: "削除に失敗しました",
    removedTitle: "プロバイダーを削除しました",
    listEmptyLine1: "設定済みのクォータプロバイダーはありません。",
    listEmptyLine2: "/quota add で追加してください（例：/quota add openkodo、/quota add deepseek、/quota add custom）。",
    configFileLabel: "設定ファイル：",
    listCreatedSuffix: "（未作成）",
    listConfiguredTitle: "設定済みのクォータプロバイダー：",
    listAlertTitle: "設定済みのクォータプロバイダー",
    helpTitle: "クォータプラグインのコマンド",
    helpText: [
      "/quota                    クォータを更新",
      "/quota add [preset|名前]  プロバイダーを選択 / 直接追加（ショートカット：/quota-add）",
      "/quota add custom         カスタムプロバイダーを対話追加（ショートカット：/quota-add custom）",
      "/quota remove [番号|名前] プロバイダーを選択 / 直接削除（ショートカット：/quota-remove）",
      "/quota list               設定済みプロバイダーを表示（ショートカット：/quota-list）",
      "/quota refresh            クォータを更新（ショートカット：/quota-refresh）",
      "/quota help               このヘルプを表示（ショートカット：/quota-help）",
      "",
      "入力欄で /quota と入力すると /quota-add、/quota-remove、/quota-list などの補完が表示されます",
      "例：/quota add deepseek、/quota remove 1、/quota add custom",
    ].join("\n"),
    unknownCmdTitle: "不明なコマンド",
    unknownCmdMsg: "/quota {sub} というサブコマンドはありません。\n利用可能：/quota、/quota add、/quota remove、/quota list",
    operationFailed: "操作に失敗しました",
    cmdGroup: "クォータ",
    cmdQuotaTitle: "クォータ：/quota [add | remove | list | help]",
    cmdAddTitle: "クォータプロバイダーを追加",
    cmdRemoveTitle: "クォータプロバイダーを削除",
    cmdListTitle: "クォータプロバイダー一覧",
    cmdRefreshTitle: "クォータを更新",
    cmdHelpTitle: "クォータプラグインのコマンドヘルプ",
  },
}

function t(key: string, vars?: Record<string, string | number>): string {
  const table = I18N[UI_LANG] ?? I18N.zh
  let text = table[key] ?? I18N.zh[key] ?? key
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value))
    }
  }
  return text
}

const GLM_QUOTA_FIELDS: FieldsConfig = {
  plan: "data.level",
  used5h: { find: "data.limits", where: { type: ["CREDIT_LIMIT", "TOKENS_LIMIT"], unit: 3 }, value: "percentage" },
  used7d: { find: "data.limits", where: { type: ["CREDIT_LIMIT", "TOKENS_LIMIT"], unit: 6 }, value: "percentage" },
  resets5h: {
    find: "data.limits",
    where: { type: ["CREDIT_LIMIT", "TOKENS_LIMIT"], unit: 3 },
    value: "nextResetTime",
  },
  resets7d: {
    find: "data.limits",
    where: { type: ["CREDIT_LIMIT", "TOKENS_LIMIT"], unit: 6 },
    value: "nextResetTime",
  },
}

const KIMI_CODE_FIELDS: FieldsConfig = {
  used5h: [
    { remaining: "limits[0].detail.remaining", total: "limits[0].detail.limit" },
    { path: "usages.limit_5h.used_ratio", scale: 100 },
  ],
  used7d: [
    { remaining: "usage.remaining", total: "usage.limit" },
    { path: "usages.limit_7d.used_ratio", scale: 100 },
  ],
  usedMonth: { path: "usages.limit_month_total.used_ratio", scale: 100 },
  resets5h: ["limits[0].detail.resetTime", "usages.limit_5h.reset_time"],
  resets7d: ["usage.resetTime", "usages.limit_7d.reset_time"],
  periodEnd: "usages.limit_month_total.reset_time",
}

const MINIMAX_FIELDS: FieldsConfig = {
  used5h: { find: "model_remains", where: { model_name: "general" }, value: "current_interval_used_percent" },
  used7d: { find: "model_remains", where: { model_name: "general" }, value: "current_weekly_used_percent" },
  resets5h: { find: "model_remains", where: { model_name: "general" }, value: "end_time" },
  resets7d: { find: "model_remains", where: { model_name: "general" }, value: "weekly_end_time" },
}

const PRESETS: Record<string, RawConfig> = {
  openkodo: {
    title: "OpenKodo",
    url: "https://api.openkodo.ai/api/plugin/usage",
    auth: { type: "bearer" },
    fields: {
      plan: "plan",
      used5h: ["window_5h_used_pct", { used: "cost_5h_micros", limit: "credits_per_5h_micros" }],
      used7d: ["window_7d_used_pct", { used: "cost_7d_micros", limit: "credits_per_week_micros" }],
      usedMonth: ["plan_used_pct", { remaining: "credits_remaining_micros", total: "credits_included_micros" }],
      resets5h: "resets_5h_at",
      resets7d: "resets_7d_at",
      periodEnd: "period_end",
      balance: "credits_remaining_micros",
    },
    balanceScale: 1_000_000,
    currency: "$",
  },
  opencode: {
    title: "OpenCode Zen",
    url: "https://opencode.ai/console/api/billing/status",
    headers: { "x-org-id": "" },
    auth: { type: "bearer" },
    fields: { plan: "mode", balance: "balanceMicroCents" },
    balanceScale: 100_000_000,
    currency: "$",
  },
  "opencode-go": {
    title: "OpenCode Go",
    url: "https://opencode.ai/inference/go/v1/usage",
    auth: { type: "bearer" },
    fields: {
      used5h: "usage.rolling.percent",
      used7d: "usage.weekly.percent",
      usedMonth: "usage.monthly.percent",
      resets5h: "usage.rolling.resetsAt",
      resets7d: "usage.weekly.resetsAt",
      periodEnd: "usage.monthly.resetsAt",
    },
  },
  deepseek: {
    title: "DeepSeek",
    url: "https://api.deepseek.com/user/balance",
    auth: { type: "bearer" },
    fields: { balance: "balance_infos[0].total_balance" },
    currency: "¥",
  },
  moonshot: {
    title: "Kimi Open Platform",
    url: "https://api.moonshot.cn/v1/users/me/balance",
    auth: { type: "bearer" },
    fields: { balance: "data.available_balance" },
    currency: "¥",
  },
  "moonshot-intl": {
    title: "Kimi Open Platform (Intl)",
    url: "https://api.moonshot.ai/v1/users/me/balance",
    auth: { type: "bearer" },
    fields: { balance: "data.available_balance" },
    currency: "$",
  },
  stepfun: {
    title: "StepFun",
    url: "https://api.stepfun.com/v1/accounts",
    auth: { type: "bearer" },
    fields: { balance: "balance" },
    currency: "¥",
  },
  "stepfun-intl": {
    title: "StepFun (Intl)",
    url: "https://api.stepfun.ai/v1/accounts",
    auth: { type: "bearer" },
    fields: { balance: "balance" },
    currency: "$",
  },
  openrouter: {
    title: "OpenRouter",
    url: "https://openrouter.ai/api/v1/key",
    auth: { type: "bearer" },
    fields: {
      plan: "data.label",
      usedMonth: { used: "data.usage", limit: "data.limit" },
      balance: "data.limit_remaining",
    },
    currency: "$",
  },
  "openrouter-credits": {
    title: "OpenRouter (Credits)",
    url: "https://openrouter.ai/api/v1/credits",
    auth: { type: "bearer" },
    fields: {
      balance: { subtract: "data.total_credits", minus: "data.total_usage" },
    },
    currency: "$",
  },
  siliconflow: {
    title: "SiliconFlow (CN)",
    url: "https://api.siliconflow.cn/v1/user/info",
    auth: { type: "bearer" },
    fields: { plan: "data.name", balance: "data.totalBalance" },
    currency: "¥",
  },
  "siliconflow-intl": {
    title: "SiliconFlow (Intl)",
    url: "https://api.siliconflow.com/v1/user/info",
    auth: { type: "bearer" },
    fields: { plan: "data.name", balance: "data.totalBalance" },
    currency: "$",
  },
  novita: {
    title: "Novita AI",
    url: "https://api.novita.ai/openapi/v1/billing/balance/detail",
    auth: { type: "bearer" },
    fields: { balance: "availableBalance" },
    balanceScale: 10_000,
    currency: "$",
  },
  ppio: {
    title: "PPIO",
    url: "https://api.ppio.com/openapi/v1/billing/balance/detail",
    auth: { type: "bearer" },
    fields: { balance: "availableBalance" },
    balanceScale: 10_000,
    currency: "¥",
  },
  ai302: {
    title: "302.AI",
    url: "https://api.302.ai/dashboard/balance",
    auth: { type: "bearer" },
    fields: { balance: "data.balance" },
    currency: "$",
  },
  api2d: {
    title: "API2D",
    url: "https://oa.api2d.net/dashboard/billing/credit_grants",
    auth: { type: "bearer" },
    fields: { balance: "total_available" },
    currency: "P",
  },
  glm: {
    title: "GLM Coding Plan",
    url: "https://open.bigmodel.cn/api/monitor/usage/quota/limit",
    auth: { type: "header", name: "Authorization", value: "{key}" },
    fields: GLM_QUOTA_FIELDS,
  },
  "glm-intl": {
    title: "GLM Coding Plan (Z.ai)",
    url: "https://api.z.ai/api/monitor/usage/quota/limit",
    auth: { type: "header", name: "Authorization", value: "{key}" },
    fields: GLM_QUOTA_FIELDS,
  },
  "kimi-code": {
    title: "Kimi Code",
    url: "https://api.kimi.com/coding/v1/usages",
    headers: { "User-Agent": "KimiCLI/1.6" },
    auth: { type: "bearer" },
    fields: KIMI_CODE_FIELDS,
  },
  "kimi-code-intl": {
    title: "Kimi Code (Intl)",
    url: "https://api.kimi.ai/coding/v1/usages",
    headers: { "User-Agent": "KimiCLI/1.6" },
    auth: { type: "bearer" },
    fields: KIMI_CODE_FIELDS,
  },
  minimax: {
    title: "MiniMax M Plan",
    url: "https://api.minimaxi.com/backend/account/token_plan/remains_percent",
    auth: { type: "bearer" },
    fields: MINIMAX_FIELDS,
  },
  "minimax-intl": {
    title: "MiniMax M Plan (Intl)",
    url: "https://api.minimax.io/backend/account/token_plan/remains_percent",
    auth: { type: "bearer" },
    fields: MINIMAX_FIELDS,
  },
}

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

function configDir(): string {
  const xdg = process.env.XDG_CONFIG_HOME
  const base = xdg && path.isAbsolute(xdg) ? xdg : path.join(homedir(), ".config")
  return path.join(base, "opencode")
}

function stripTrailingCommas(input: string): string {
  let output = ""
  let inString = false
  let quote = ""
  let escaped = false
  let index = 0
  while (index < input.length) {
    const char = input[index]!
    if (inString) {
      output += char
      if (escaped) escaped = false
      else if (char === "\\") escaped = true
      else if (char === quote) inString = false
    } else if (char === '"' || char === "'") {
      inString = true
      quote = char
      output += char
    } else if (char === ",") {
      let lookahead = index + 1
      while (lookahead < input.length && /\s/u.test(input[lookahead]!)) lookahead += 1
      if (input[lookahead] === "}" || input[lookahead] === "]") {
        index += 1
        continue
      }
      output += char
    } else {
      output += char
    }
    index += 1
  }
  return output
}

function stripJsonComments(input: string): string {
  let output = ""
  let inString = false
  let quote = ""
  let escaped = false
  let index = 0
  while (index < input.length) {
    const char = input[index]!
    const next = input[index + 1]
    if (inString) {
      output += char
      if (escaped) escaped = false
      else if (char === "\\") escaped = true
      else if (char === quote) inString = false
    } else if (char === '"' || char === "'") {
      inString = true
      quote = char
      output += char
    } else if (char === "/" && next === "/") {
      while (index < input.length && input[index] !== "\n") index += 1
      output += "\n"
      continue
    } else if (char === "/" && next === "*") {
      index += 2
      while (index < input.length && !(input[index] === "*" && input[index + 1] === "/")) index += 1
      index += 2
      continue
    } else {
      output += char
    }
    index += 1
  }
  return stripTrailingCommas(output)
}

function mergeConfig(base: RawConfig, raw: RawConfig): RawConfig {
  return {
    ...base,
    ...raw,
    auth: { ...(base.auth ?? {}), ...(raw.auth ?? {}) },
    fields: { ...(base.fields ?? {}), ...(raw.fields ?? {}) },
    headers: { ...(base.headers ?? {}), ...(raw.headers ?? {}) },
  }
}

async function readConfigDocument(): Promise<{ file: string; exists: boolean; data: any | null }> {
  const envPath = process.env.OPENCODE_QUOTA_CONFIG?.trim()
  const candidates = [
    envPath,
    path.join(configDir(), "quota.jsonc"),
    path.join(configDir(), "quota.json"),
  ].filter((item): item is string => Boolean(item))

  for (const file of candidates) {
    let text: string
    try {
      text = await readFile(file, "utf8")
    } catch (error: any) {
      if (error?.code === "ENOENT") continue
      throw new Error(t("readError", { file, error: error?.message ?? error }))
    }

    let parsed: any
    try {
      parsed = JSON.parse(stripJsonComments(text.replace(/^\uFEFF/u, "")))
    } catch (error) {
      throw new Error(t("parseError", { file, error: error instanceof Error ? error.message : String(error) }))
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(t("formatError", { file }))
    }
    return { file, exists: true, data: parsed }
  }

  return { file: envPath || path.join(configDir(), "quota.json"), exists: false, data: null }
}

function rawSourcesFromDoc(data: any): RawConfig[] {
  if (!data || typeof data !== "object" || Array.isArray(data)) return []
  if (Array.isArray(data.sources)) {
    return data.sources.filter(
      (item: any): item is RawConfig => Boolean(item) && typeof item === "object" && !Array.isArray(item),
    )
  }
  return [data as RawConfig]
}

async function saveSources(file: string, data: any, sources: RawConfig[]): Promise<void> {
  const document =
    data && typeof data === "object" && !Array.isArray(data) && Array.isArray(data.sources)
      ? { ...data, sources }
      : { sources }
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, `${JSON.stringify(document, null, 2)}\n`, "utf8")
}

function rawSourceTitle(raw: any, index: number): string {
  if (raw && typeof raw === "object") {
    if (typeof raw.title === "string" && raw.title.trim()) return raw.title.trim()
    const presetName = typeof raw.preset === "string" ? raw.preset.trim() : ""
    if (presetName && PRESETS[presetName]?.title) return PRESETS[presetName].title!
  }
  return t("fallbackProvider", { index: index + 1 })
}

function rawSourceDescription(raw: any): string {
  if (!raw || typeof raw !== "object") return t("unknown")
  const presetName = typeof raw.preset === "string" ? raw.preset.trim() : ""
  if (presetName) return `preset: ${presetName}${raw.url ? ` · ${raw.url}` : ""}`
  if (typeof raw.url === "string") return raw.url
  return t("custom")
}

function rawSourceKeyStatus(raw: any): string {
  if (!raw || typeof raw !== "object") return t("keyMissing")
  const auth = raw.auth && typeof raw.auth === "object" ? raw.auth : {}
  const type = typeof auth.type === "string" ? auth.type : "bearer"
  if (type === "none") return t("keyNotNeeded")
  const rawKey = typeof auth.key === "string" ? auth.key.trim() : ""
  if (!rawKey) return t("keyMissing")
  if (resolveSecret(rawKey)) return t("keyFilled")
  return t("keyEnvUnset")
}

function presetDescription(preset: RawConfig): string {
  const fields = preset.fields ?? {}
  const kinds: string[] = []
  const windows = [fields.used5h ? "5h" : "", fields.used7d ? t("kindWeek") : "", fields.usedMonth ? t("kindMonth") : ""].filter(Boolean)
  if (windows.length) kinds.push(windows.join("/"))
  if (fields.balance) kinds.push(t("kindBalance"))
  let host = ""
  if (preset.url) {
    try {
      host = new URL(preset.url).host
    } catch {
      host = ""
    }
  }
  return `${kinds.join(" + ") || t("custom")}${host ? ` · ${host}` : ""}`
}

const PRESET_ALIASES: Record<string, string> = {
  zen: "opencode",
  "opencode-zen": "opencode",
  kimi: "moonshot",
  "302": "ai302",
  "glm-coding": "glm",
  "zai": "glm-intl",
}

function resolvePresetKey(input: string): string | undefined {
  const query = input.trim().toLowerCase()
  if (!query) return undefined
  if (PRESETS[query]) return query
  const alias = PRESET_ALIASES[query]
  if (alias && PRESETS[alias]) return alias
  for (const [key, preset] of Object.entries(PRESETS)) {
    if (key.toLowerCase() === query) return key
    if (typeof preset.title === "string" && preset.title.toLowerCase() === query) return key
  }
  return undefined
}

async function loadRawSources(): Promise<RawConfig[]> {
  const doc = await readConfigDocument()
  if (!doc.exists) return []
  return rawSourcesFromDoc(doc.data)
}

async function loadSourceConfig(rawSource: any, index: number): Promise<QuotaConfig> {
  const source: RawConfig = rawSource && typeof rawSource === "object" ? rawSource : {}
  const presetName = typeof source.preset === "string" ? source.preset.trim() : ""
  let base: RawConfig = {}
  if (presetName) {
    const preset = PRESETS[presetName]
    if (!preset) throw new Error(t("unknownPreset", { name: presetName }))
    base = preset
  }
  const raw = mergeConfig(base, source)
  return normalizeConfig(raw, presetName ? `preset:${presetName}` : t("itemFallback", { index: index + 1 }))
}

function normalizeConfig(raw: RawConfig, source: string): QuotaConfig {
  const title = typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : t("defaultTitle")
  const url = typeof raw.url === "string" ? raw.url.trim() : ""
  if (!url) throw new Error(t("missingUrl", { source }))
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("protocol")
  } catch {
    throw new Error(t("invalidUrl", { url }))
  }

  const auth: AuthConfig = raw.auth && typeof raw.auth === "object" ? { ...raw.auth } : {}
  const authType = auth.type ?? "bearer"
  if (!["bearer", "header", "query", "none"].includes(authType)) {
    throw new Error(t("invalidAuthType", { type: String(authType) }))
  }
  auth.type = authType

  const headers: Record<string, string> = {}
  if (raw.headers && typeof raw.headers === "object") {
    for (const [key, value] of Object.entries(raw.headers)) {
      if (typeof value === "string") headers[key] = value
    }
  }

  const scale = raw.balanceScale === undefined ? 1 : Number(raw.balanceScale)
  if (!Number.isFinite(scale) || scale <= 0) throw new Error(t("invalidScale"))

  const fields: FieldsConfig = raw.fields && typeof raw.fields === "object" ? { ...raw.fields } : {}

  return {
    title,
    url,
    method: typeof raw.method === "string" && raw.method.trim() ? raw.method.trim().toUpperCase() : "GET",
    headers,
    auth,
    fields,
    balanceScale: scale,
    currency: typeof raw.currency === "string" ? raw.currency : "$",
  }
}

function resolveSecret(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const envMatch = /^\{env:([^}]+)\}$/iu.exec(trimmed)
  if (envMatch) {
    const resolved = process.env[envMatch[1]!.trim()]?.trim()
    return resolved || undefined
  }
  return trimmed
}

// 只使用用户在插件配置里明确填写的 Key（直接值或用户自己写的 {env:变量名}）。
// 不会去扫描 opencode.json、auth.json 或其它 provider 的配置。
function loadApiKey(auth: AuthConfig): string | undefined {
  return resolveSecret(auth.key)
}

function finiteNumber(value: unknown): number | undefined {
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

function percentFromParts(used: unknown, limit: unknown): number | undefined {
  const c = finiteNumber(used)
  const l = finiteNumber(limit)
  if (c === undefined || l === undefined || l <= 0) return undefined
  return (c / l) * 100
}

function getPath(data: any, fieldPath: string): unknown {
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

function findItem(data: any, spec: FindSpec): any {
  const list = getPath(data, spec.find)
  if (!Array.isArray(list)) return undefined
  const conditions = spec.where ?? {}
  for (const item of list) {
    if (!item || typeof item !== "object") continue
    let matched = true
    for (const [key, expected] of Object.entries(conditions)) {
      const actual = getPath(item, key)
      if (!matchesExpected(actual, expected)) {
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

function resolveText(data: any, spec: TextSpec | undefined): string | undefined {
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

function resolvePercent(data: any, spec: FieldSpec | undefined): number | undefined {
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

function resolveAmount(data: any, spec: AmountSpec | undefined): number | undefined {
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

function parseUsage(data: any, config: QuotaConfig): Usage {
  const fields = config.fields
  const rawBalance = resolveAmount(data, fields.balance)
  return {
    plan: resolveText(data, fields.plan),
    used5h: resolvePercent(data, fields.used5h),
    used7d: resolvePercent(data, fields.used7d),
    usedMonth: resolvePercent(data, fields.usedMonth),
    resets5h: resolveText(data, fields.resets5h),
    resets7d: resolveText(data, fields.resets7d),
    periodEnd: resolveText(data, fields.periodEnd),
    balance: rawBalance === undefined ? undefined : rawBalance / config.balanceScale,
  }
}

function applyAuth(
  urlString: string,
  headers: Record<string, string>,
  auth: AuthConfig,
  key: string | undefined,
): { url: string; headers: Record<string, string> } {
  const resultHeaders: Record<string, string> = { Accept: "application/json" }
  const fill = (template: string) => {
    let output = template.replace(/\{env:([^}]+)\}/giu, (_match, name: string) => {
      return process.env[name.trim()]?.trim() ?? ""
    })
    if (key !== undefined) output = output.replaceAll("{key}", key)
    return output
  }

  for (const [name, value] of Object.entries(headers)) {
    const rendered = fill(value)
    if (rendered.trim()) resultHeaders[name] = rendered
  }

  const type = auth.type ?? "bearer"
  if (type === "none") return { url: urlString, headers: resultHeaders }
  if (!key) throw new Error(t("missingKeyError"))

  if (type === "bearer") {
    resultHeaders[auth.name?.trim() || "Authorization"] = fill(auth.value ?? "Bearer {key}")
    return { url: urlString, headers: resultHeaders }
  }

  if (type === "header") {
    const name = auth.name?.trim()
    if (!name) throw new Error(t("headerNameRequired"))
    resultHeaders[name] = fill(auth.value ?? "{key}")
    return { url: urlString, headers: resultHeaders }
  }

  const name = auth.name?.trim() || "key"
  const url = new URL(urlString)
  url.searchParams.set(name, fill(auth.value ?? "{key}"))
  return { url: url.toString(), headers: resultHeaders }
}

function missingKeyMessage(config: QuotaConfig): string {
  return t("apiKeyMissing", { title: config.title })
}

async function fetchUsage(config: QuotaConfig, signal: AbortSignal): Promise<Usage> {
  const authType = config.auth.type ?? "bearer"
  const key = authType === "none" ? undefined : loadApiKey(config.auth)
  if (authType !== "none" && !key) throw new Error(missingKeyMessage(config))

  const request = applyAuth(config.url, config.headers, config.auth, key)
  const response = await fetch(request.url, {
    method: config.method,
    headers: request.headers,
    signal,
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)

  let data: any
  try {
    data = await response.json()
  } catch {
    throw new Error(t("invalidJson"))
  }
  if (!data || typeof data !== "object") throw new Error(t("badResponse"))
  return parseUsage(data, config)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function remainingPercent(used: number | undefined): number | undefined {
  if (used === undefined) return undefined
  return clamp(100 - used, 0, 100)
}

function formatPercent(used: number | undefined): string {
  const remaining = remainingPercent(used)
  if (remaining === undefined) return "--"
  if (remaining >= 99.95) return "100%"
  return `${remaining.toFixed(1)}%`
}

function formatBar(used: number | undefined): string {
  const remaining = remainingPercent(used)
  if (remaining === undefined) return "░".repeat(BAR_WIDTH)
  const filled = Math.round((remaining / 100) * BAR_WIDTH)
  return "█".repeat(filled) + "░".repeat(BAR_WIDTH - filled)
}

function quotaColor(used: number | undefined, colors: Colors): string {
  const remaining = remainingPercent(used)
  if (remaining === undefined) return colors.muted
  if (remaining <= 10) return colors.error
  if (remaining < 30) return colors.warning
  return colors.success
}

function parseTime(value: string | undefined): number | undefined {
  if (!value) return undefined
  const numeric = Number(value)
  if (Number.isFinite(numeric) && value.trim() !== "") {
    if (numeric <= 0) return undefined
    return numeric < 1e12 ? numeric * 1000 : numeric
  }
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function formatCountdown(iso: string | undefined, now: number): string {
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

function formatAmount(amount: number | undefined, currency: string): string {
  if (amount === undefined) return "--"
  return `${currency}${amount.toFixed(2)}`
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

  // 只显示接口实际返回了数据的行：
  // 没有 5h/周限额的套餐、直购账号只配了余额时，不会出现空的占位行。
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

function QuotaPanel(props: { snapshot: Snapshot; theme: Theme }) {
  const colors = resolveColors(props.theme)
  return (
    <box flexDirection="column" flexShrink={0} gap={1}>
      {props.snapshot.sources.length === 0 ? (
        <text fg={colors.muted}>
          {props.snapshot.loaded ? t("noProviders") : t("loading")}
        </text>
      ) : (
        props.snapshot.sources.map((source) => <SourcePanel source={source} theme={props.theme} />)
      )}
      <text fg={colors.muted}>{t("commandHint")}</text>
    </box>
  )
}

function sourceSummaryBody(source: SourceState): string {
  const usage = source.usage
  if (!usage) return source.error ? t("loadFailed", { error: source.error }) : t("loading")
  const currency = source.config?.currency ?? "$"
  const parts = [
    usage.plan,
    usage.used5h !== undefined ? `5h ${formatPercent(usage.used5h)}` : undefined,
    usage.used7d !== undefined ? t("weekSummary", { value: formatPercent(usage.used7d) }) : undefined,
    usage.usedMonth !== undefined ? t("monthSummary", { value: formatPercent(usage.usedMonth) }) : undefined,
    usage.balance !== undefined ? t("balanceSummary", { value: formatAmount(usage.balance, currency) }) : undefined,
  ].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(" · ") : t("noData")
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

function normalizeCommandArgs(input: unknown): string {
  const raw = typeof input === "string" ? input.trim() : ""
  if (!raw) return ""
  if (raw === "/quota" || raw === "quota") return ""
  if (raw.startsWith("/quota ")) return raw.slice(7).trim()
  if (raw.startsWith("quota ")) return raw.slice(6).trim()
  return raw
}

export default Plugin.define({
  id: "quota.panel",
  setup(context) {
    UI_LANG = detectLanguage(context?.options)
    const [snapshot, setSnapshot] = createSignal<Snapshot>({
      sources: [],
      loaded: false,
      updatedAt: null,
    })

    let stopped = false
    let inFlight: Promise<void> | null = null
    let activeController: AbortController | null = null

    const refresh = (manual = false): Promise<void> => {
      if (stopped) return Promise.resolve()
      if (inFlight) return inFlight

      const controller = new AbortController()
      activeController = controller
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

      const run = (async () => {
        try {
          const rawSources = await loadRawSources()
          const previous = snapshot().sources
          const results: SourceState[] = await Promise.all(
            rawSources.map(async (rawSource, index): Promise<SourceState> => {
              const fallbackTitle = rawSourceTitle(rawSource, index)
              const prev = previous[index]
              try {
                const config = await loadSourceConfig(rawSource, index)
                const usage = await fetchUsage(config, controller.signal)
                return { title: config.title, config, usage, error: null, updatedAt: Date.now() }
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
          if (stopped) return
          setSnapshot({ sources: results, loaded: true, updatedAt: Date.now() })

          if (manual) {
            const failed = results.filter((source) => source.error)
            if (results.length === 0) {
              context.ui.toast.show({
                title: t("refreshEmptyTitle"),
                message: t("refreshEmptyMsg"),
              })
            } else if (failed.length === 0) {
              const title = results.length === 1 ? t("refreshedSingle", { title: results[0]!.title }) : t("refreshedMultiple")
              const message =
                results.length === 1
                  ? sourceSummaryBody(results[0]!)
                  : results.map((source) => `${source.title}: ${sourceSummaryBody(source)}`).join("\n")
              context.ui.toast.show({ title, message })
            } else if (failed.length === results.length) {
              const title =
                results.length === 1 && results[0]?.config?.title
                  ? t("failedSingle", { title: results[0].config.title })
                  : t("failedGeneric")
              const message =
                results.length === 1
                  ? failed[0]!.error ?? t("unknownError")
                  : failed.map((source) => `${source.title}: ${source.error}`).join("\n")
              context.ui.toast.show({ title, message })
            } else {
              const message = results
                .map((source) =>
                  source.error
                    ? `${source.title}: ${source.error}`
                    : `${source.title}: ${sourceSummaryBody(source)}`,
                )
                .join("\n")
              context.ui.toast.show({ title: t("partialFailed"), message })
            }
          }
        } catch (error) {
          if (stopped) return
          const aborted = controller.signal.aborted
          const message = aborted ? t("timeout") : error instanceof Error ? error.message : String(error)
          setSnapshot({
            sources: [{ title: t("defaultTitle"), config: null, usage: null, error: message, updatedAt: null }],
            loaded: true,
            updatedAt: Date.now(),
          })
          if (manual) {
            context.ui.toast.show({ title: t("failedGeneric"), message })
          }
        } finally {
          clearTimeout(timeout)
          if (activeController === controller) activeController = null
          inFlight = null
        }
      })()

      inFlight = run
      return run
    }

    const refreshAfterChange = async () => {
      if (inFlight) await inFlight.catch(() => {})
      await refresh(false)
    }

    const toastError = (title: string, message: string) => {
      context.ui.toast.show({ title, message })
    }

    const ask = async (title: string, placeholder?: string): Promise<string | undefined> => {
      const value = await context.ui.dialog.prompt({ title, placeholder })
      if (value === undefined || value === null) return undefined
      return String(value).trim()
    }

    const appendSource = async (source: RawConfig) => {
      const doc = await readConfigDocument()
      const list = rawSourcesFromDoc(doc.data)
      await saveSources(doc.file, doc.data, [...list, source])
    }

    const addPreset = async (name: string) => {
      const preset = PRESETS[name]
      if (!preset) {
        toastError(t("addUnknownTitle"), t("addUnknownMsg", { name }))
        return
      }
      try {
        const doc = await readConfigDocument()
        const list = rawSourcesFromDoc(doc.data)
        const existingIndex = list.findIndex(
          (source) => typeof source.preset === "string" && source.preset.trim() === name,
        )
        if (existingIndex >= 0) {
          const existing = list[existingIndex]!
          const existingConfig = normalizeConfig(mergeConfig(preset, existing), `preset:${name}`)
          if ((existingConfig.auth.type ?? "bearer") === "none") {
            context.ui.toast.show({
              title: t("providerExistsTitle"),
              message: t("providerExistsMsg", { title: existingConfig.title }),
            })
            return
          }
          const keyInput = await ask(
            t("updateKeyPrompt", { title: existingConfig.title }),
            t("keyPlaceholder"),
          )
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
          context.ui.toast.show({
            title: t("keyUpdatedTitle"),
            message: t("keyUpdatedMsg", { title: existingConfig.title }),
          })
          await refreshAfterChange()
          return
        }
        const source: RawConfig = { preset: name }
        const config = normalizeConfig(mergeConfig(preset, source), `preset:${name}`)
        if ((config.auth.type ?? "bearer") !== "none") {
          const keyInput = await ask(
            t("presetKeyPrompt", { title: config.title }),
            t("keyPlaceholder"),
          )
          if (keyInput === undefined) return
          if (keyInput) source.auth = { key: keyInput }
        }
        const headerOverrides: Record<string, string> = {}
        for (const [headerName, template] of Object.entries(config.headers)) {
          const envMatches = [...template.matchAll(/\{env:([^}]+)\}/giu)]
          const unresolved = envMatches.some((match) => !process.env[match[1]!.trim()]?.trim())
          if (template.trim() !== "" && !unresolved) continue
          const value = await ask(
            t("headerPrompt", { header: headerName }),
            headerName === "x-org-id" ? "wrk_..." : "",
          )
          if (value === undefined) return
          if (value) headerOverrides[headerName] = value
        }
        if (Object.keys(headerOverrides).length > 0) source.headers = headerOverrides
        await saveSources(doc.file, doc.data, [...list, source])
      } catch (error) {
        toastError(t("addFailedTitle"), error instanceof Error ? error.message : String(error))
        return
      }
      context.ui.toast.show({
        title: t("addedTitle"),
        message: t("addedMsg", { title: preset.title ?? name }),
      })
      await refreshAfterChange()
    }

    const addCustomSource = async () => {
      const kind = await context.ui.dialog.select({
        title: t("customTypeTitle"),
        options: [
          { title: t("balanceOnlyTitle"), value: "balance", description: t("balanceOnlyDesc") },
          { title: t("quotaWindowTitle"), value: "quota", description: t("quotaWindowDesc") },
        ],
      })
      if (kind === undefined || kind === null) return

      const title = await ask(t("customNamePrompt"), t("nameExample"))
      if (title === undefined) return
      if (!title) {
        toastError(t("addFailedTitle"), t("nameEmpty"))
        return
      }

      const url = await ask(t("urlPrompt"), "https://example.com/api/usage")
      if (url === undefined) return
      if (!isHttpUrl(url)) {
        toastError(t("addFailedTitle"), t("urlInvalid"))
        return
      }

      const keyInput = await ask(t("customKeyPrompt"), "{env:MY_API_KEY}")
      if (keyInput === undefined) return
      const auth: AuthConfig = keyInput ? { type: "bearer", key: keyInput } : { type: "none" }

      const fields: FieldsConfig = {}
      if (kind === "quota") {
        const fieldPrompts: Array<["used5h" | "used7d" | "usedMonth", string, string]> = [
          ["used5h", t("used5hPrompt"), "data.used_5h_pct"],
          ["used7d", t("used7dPrompt"), "data.used_7d_pct"],
          ["usedMonth", t("usedMonthPrompt"), "data.used_month_pct"],
        ]
        for (const [field, label, placeholder] of fieldPrompts) {
          const value = await ask(label, placeholder)
          if (value === undefined) return
          if (value) fields[field] = value
        }
        if (!fields.used5h && !fields.used7d && !fields.usedMonth) {
          toastError(t("addFailedTitle"), t("atLeastOneField"))
          return
        }
      }

      const balancePath = await ask(
        kind === "balance" ? t("balancePathPrompt") : t("balancePathOptional"),
        "data.balance",
      )
      if (balancePath === undefined) return

      let currency: string | undefined
      let balanceScale: number | undefined
      if (balancePath) {
        fields.balance = balancePath
        const currencyInput = await ask(t("currencyPrefixPrompt"), "$")
        if (currencyInput === undefined) return
        currency = currencyInput || "$"
        const scaleInput = await ask(t("scalePrompt"), "1")
        if (scaleInput === undefined) return
        if (scaleInput) {
          const parsed = Number(scaleInput)
          if (!Number.isFinite(parsed) || parsed <= 0) {
            toastError(t("addFailedTitle"), t("scaleInvalid"))
            return
          }
          balanceScale = parsed
        }
      } else if (kind === "balance") {
        toastError(t("addFailedTitle"), t("balancePathRequired"))
        return
      }

      const source: RawConfig = { title, url, auth, fields }
      if (balanceScale !== undefined) source.balanceScale = balanceScale
      if (currency !== undefined) source.currency = currency

      try {
        await appendSource(source)
      } catch (error) {
        toastError(t("addFailedTitle"), error instanceof Error ? error.message : String(error))
        return
      }
      context.ui.toast.show({ title: t("addedTitle"), message: t("addedMsg", { title }) })
      await refreshAfterChange()
    }

    const handleAdd = async (arg: string) => {
      const query = arg.trim()
      if (query && ["custom", "自定义"].includes(query.toLowerCase())) {
        await addCustomSource()
        return
      }
      if (query) {
        const presetName = resolvePresetKey(query)
        if (!presetName) {
          toastError(t("unknownPresetQueryTitle"), t("unknownPresetQueryMsg", { query }))
          return
        }
        await addPreset(presetName)
        return
      }

      const options = Object.entries(PRESETS).map(([name, preset]) => ({
        title: preset.title ?? name,
        value: `preset:${name}`,
        description: presetDescription(preset),
        category:
          preset.fields?.used5h || preset.fields?.used7d || preset.fields?.usedMonth
            ? t("categoryQuota")
            : t("categoryBalance"),
      }))
      options.push({
        title: t("customOptionTitle"),
        value: "custom",
        description: t("customOptionDesc"),
        category: t("categoryCustom"),
      })

      const choice = await context.ui.dialog.select({
        title: t("addSelectTitle"),
        options,
      })
      if (choice === undefined || choice === null) return
      if (choice === "custom") {
        await addCustomSource()
        return
      }
      const presetName = String(choice).replace(/^preset:/, "")
      await addPreset(presetName)
    }

    const handleRemove = async (arg: string) => {
      let doc: Awaited<ReturnType<typeof readConfigDocument>>
      try {
        doc = await readConfigDocument()
      } catch (error) {
        toastError(t("readConfigFailedTitle"), error instanceof Error ? error.message : String(error))
        return
      }
      const list = rawSourcesFromDoc(doc.data)
      if (list.length === 0) {
        context.ui.toast.show({
          title: t("noRemovableTitle"),
          message: t("noRemovableMsg"),
        })
        return
      }

      let index = -1
      const query = arg.trim()
      if (!query) {
        const choice = await context.ui.dialog.select({
          title: t("removeSelectTitle"),
          options: list.map((raw, itemIndex) => ({
            title: rawSourceTitle(raw, itemIndex),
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
          index = list.findIndex((raw, itemIndex) => {
            const presetName = typeof raw.preset === "string" ? raw.preset.trim().toLowerCase() : ""
            const title = rawSourceTitle(raw, itemIndex).toLowerCase()
            return presetName === lower || title === lower
          })
        }
        if (index < 0) {
          toastError(t("notFoundTitle"), t("notFoundMsg", { query }))
          return
        }
      }

      const removedTitle = rawSourceTitle(list[index], index)
      try {
        await saveSources(
          doc.file,
          doc.data,
          list.filter((_, itemIndex) => itemIndex !== index),
        )
      } catch (error) {
        toastError(t("removeFailedTitle"), error instanceof Error ? error.message : String(error))
        return
      }
      context.ui.toast.show({ title: t("removedTitle"), message: removedTitle })
      await refreshAfterChange()
    }

    const handleList = async () => {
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
          message = [t("listConfiguredTitle")]
          message.push(
            ...list.map(
              (raw, index) =>
                `${index + 1}. ${rawSourceTitle(raw, index)} (${rawSourceDescription(raw)} · ${rawSourceKeyStatus(raw)})`,
            ),
          )
          message.push("", `${t("configFileLabel")}${doc.file}`)
          message = message.join("\n")
        }
        await context.ui.dialog.alert({ title: t("listAlertTitle"), message })
      } catch (error) {
        toastError(t("readConfigFailedTitle"), error instanceof Error ? error.message : String(error))
      }
    }

    const showHelp = async () => {
      await context.ui.dialog.alert({
        title: t("helpTitle"),
        message: t("helpText"),
      })
    }

    const runCommand = async (input?: string) => {
      const args = normalizeCommandArgs(input)
      if (!args) {
        await refresh(true)
        return
      }
      const [sub, ...rest] = args.split(/\s+/)
      const restText = rest.join(" ")
      switch (sub!.toLowerCase()) {
        case "add":
          await handleAdd(restText)
          break
        case "remove":
        case "rm":
        case "delete":
        case "del":
          await handleRemove(restText)
          break
        case "list":
        case "ls":
          await handleList()
          break
        case "refresh":
          await refresh(true)
          break
        case "help":
          await showHelp()
          break
        default:
          await context.ui.dialog.alert({
            title: t("unknownCmdTitle"),
            message: t("unknownCmdMsg", { sub: sub! }),
          })
          break
      }
    }

    // 用 before 而不是 append：
    // 1) 固定在右侧栏内容顶部，侧栏装了很多其他插件时不会被挤到滚动区底部；
    // 2) before/after 位于 slot 的 replace 分支之外，即使别的插件 replace 了 sidebar.content 也不会把额度面板盖掉。
    // 面板自身是普通文档流里的独立块并关闭收缩，不会和其他插件重叠。
    const disposeSidebar = context.ui.slot({
      before: "sidebar.content",
      render: () => <QuotaPanel snapshot={snapshot()} theme={context.theme} />,
    })

    const runSafely = (handler: (input?: string) => Promise<void>) => (input?: string) => {
      void handler(input).catch((error) => {
        toastError(t("operationFailed"), error instanceof Error ? error.message : String(error))
      })
    }

    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "quota.command",
          title: t("cmdQuotaTitle"),
          group: t("cmdGroup"),
          palette: true,
          suggested: true,
          slash: { name: "quota", arguments: true },
          run: runSafely(runCommand),
        },
        {
          id: "quota.add",
          title: t("cmdAddTitle"),
          group: t("cmdGroup"),
          palette: true,
          suggested: true,
          slash: { name: "quota-add", arguments: true },
          run: runSafely(async (input?: string) => {
            await handleAdd(typeof input === "string" ? input.trim() : "")
          }),
        },
        {
          id: "quota.remove",
          title: t("cmdRemoveTitle"),
          group: t("cmdGroup"),
          palette: true,
          suggested: true,
          slash: { name: "quota-remove", arguments: true },
          run: runSafely(async (input?: string) => {
            await handleRemove(typeof input === "string" ? input.trim() : "")
          }),
        },
        {
          id: "quota.list",
          title: t("cmdListTitle"),
          group: t("cmdGroup"),
          palette: true,
          suggested: true,
          slash: { name: "quota-list" },
          run: runSafely(async () => {
            await handleList()
          }),
        },
        {
          id: "quota.refresh",
          title: t("cmdRefreshTitle"),
          group: t("cmdGroup"),
          palette: true,
          suggested: true,
          slash: { name: "quota-refresh" },
          run: runSafely(async () => {
            await refresh(true)
          }),
        },
        {
          id: "quota.help",
          title: t("cmdHelpTitle"),
          group: t("cmdGroup"),
          palette: true,
          suggested: true,
          slash: { name: "quota-help" },
          run: runSafely(async () => {
            await showHelp()
          }),
        },
      ],
    }))

    void refresh(false)
    const timer = setInterval(() => {
      void refresh(false)
    }, REFRESH_INTERVAL_MS)

    return () => {
      stopped = true
      clearInterval(timer)
      activeController?.abort()
      disposeSidebar()
    }
  },
})
