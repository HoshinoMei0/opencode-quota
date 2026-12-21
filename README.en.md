# OpenCode Quota Plugin (Universal)

[中文](./README.md) | **English** | [日本語](./README.ja.md)

An OpenCode TUI sidebar plugin that shows quota / balance for your API providers, refreshes every minute automatically, supports adding multiple providers at once, and lets you add or remove providers from the UI with `/quota` commands — no manual config editing required.

It started from the OpenKodo quota plugin, but **is not tied to OpenKodo**: it ships with a set of common provider presets and also supports arbitrary custom APIs via `/quota add custom`. When no config exists, the panel is empty; use `/quota add` to choose a provider and enter its API key.

## Installation

### Option 1: Native OpenCode plugin command (recommended)

```bash
opencode plugin add github:HoshinoMei0/opencode-quota
```

Manage it with OpenCode's built-in commands:

```bash
opencode plugin list
opencode plugin check
opencode plugin update opencode-quota
opencode plugin remove opencode-quota
```

You can also manually add the package name to `~/.config/opencode/cli.json` (or `opencode.json`):

```json
{
  "plugins": ["opencode-quota"]
}
```

> Note: the repo contains `package.json`, so OpenCode installs `opencode-quota` as a standard plugin package. After updating the repo, run `opencode plugin update`, then `/reload` in OpenCode or restart the TUI.

### Option 2: Manually copy into the global plugin directory

The plugin consists of thin entry files (`tui.tsx`, `index.ts`) and modules under `src/` (`core` / `providers` / `tui`); no build step and no edits to `opencode.json` are needed.

#### git clone (easy updates)

```bash
mkdir -p ~/.config/opencode/plugins
git clone https://github.com/HoshinoMei0/opencode-quota.git ~/.config/opencode/plugins/quota
```

To update:

```bash
git -C ~/.config/opencode/plugins/quota pull
```

#### Download ZIP from GitHub

1. Open the repository page and click **Code → Download ZIP**;
2. Extract it and copy/rename the repository directory to:
   ```
   ~/.config/opencode/plugins/quota
   ```
3. Make sure the final path is `~/.config/opencode/plugins/quota/tui.tsx` (no extra nested directory).

Or with commands:

```bash
mkdir -p ~/.config/opencode/plugins
cp -r opencode-quota-main ~/.config/opencode/plugins/quota
ls ~/.config/opencode/plugins/quota/tui.tsx
```

### First-time setup

1. Open OpenCode and run `/reload` (or restart the TUI);
2. Type `/quota-add` or `/quota add`, choose a provider (e.g. OpenKodo, DeepSeek), and enter the API key when prompted;
3. The quota panel appears in the sidebar. Use `/quota list` to view configured providers and key status.

> To uninstall a manually installed copy, delete `~/.config/opencode/plugins/quota`.

## Commands

Type these in the OpenCode input box. Typing `/quota` shows completion hints for `/quota-add`, `/quota-remove`, `/quota-list`, `/quota-refresh`, `/quota-help`, etc. The sidebar panel also shows a command hint at the bottom, and the command palette contains matching entries.

| Command                         | Shortcut                        | Description                                                                  |
| ------------------------------- | ------------------------------- | ---------------------------------------------------------------------------- |
| `/quota`                        | `/quota-refresh`                | Refresh all configured providers now                                         |
| `/quota add`                    | `/quota-add`                    | Open a picker: built-in presets + "Custom provider…"                         |
| `/quota add <preset>`           | `/quota-add <preset>`           | Add a built-in preset directly, e.g. `/quota add deepseek`, `/quota add glm` |
| `/quota add custom`             | `/quota-add custom`             | Interactive wizard to add a custom provider (no manual config edit)          |
| `/quota remove`                 | `/quota-remove`                 | Pick a configured provider to remove                                         |
| `/quota remove <index or name>` | `/quota-remove <index or name>` | Remove directly, e.g. `/quota remove 2`, `/quota remove deepseek`            |
| `/quota list`                   | `/quota-list`                   | View configured providers and config file path                               |
| `/quota help`                   | `/quota-help`                   | Show command help                                                            |

> The command palette also has separate entries for adding, removing, listing, refreshing, and help.

Notes:

- With no config file, no provider is shown automatically; the panel says "未添加服务商，输入 /quota add 添加" and `/quota list` reports that nothing is configured. After adding via `/quota add openkodo` (or any preset / custom), the list is written to `~/.config/opencode/quota.json`, containing only providers you explicitly added.
- If command behavior looks stale right after replacing plugin files, run `/reload` or restart the TUI to reload the plugin.
- Adding via `/quota add <preset>` prompts for an API key (you can enter `{env:VAR_NAME}`, or leave empty to fill later; running `/quota add <same preset>` again updates the key). The key is stored only in `~/.config/opencode/quota.json`.
- Key resolution order: `auth.key` in plugin config → environment variables (`auth.env` and `<PROVIDER>_API_KEY`) → the matching provider key in OpenCode `opencode.json(c)` → OpenCode `auth.json` → an OpenCode provider with the same endpoint host.
- Add/remove commands rewrite `quota.json` as plain JSON; JSONC comments in the file will not be preserved.
- After adding or removing, the plugin reloads and refreshes automatically.

### Custom provider wizard (`/quota add custom`)

The wizard asks for: type (balance only / quota windows), name, URL, API key (enter directly or use `{env:VAR_NAME}`; empty means no auth), and field paths.

- **Balance only**: asks for the balance field path, currency prefix (default `$`), and balance divisor (default `1`; use `10000` if the API returns 1/10000 units).
- **Quota windows**: asks for 5-hour / weekly / monthly "used percentage" field paths (0-100, leave blank to skip, at least one required), then optionally a balance field.
- Wizard auth supports Bearer or none only; for custom header / query auth, complex field mappings, or reset-time fields, edit `quota.json` directly (format below).

## Built-in presets

### Balance / pay-as-you-go

| preset               | Shows                           | Endpoint                                          | Key                    | Notes                                                                                                                                                                                                                                                                |
| -------------------- | ------------------------------- | ------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openkodo`           | 5h / week / month / balance     | `api.openkodo.ai/api/plugin/usage`                | Enter via `/quota add` | Original OpenKodo endpoint; prompts for key when added                                                                                                                                                                                                               |
| `opencode`           | mode / balance                  | `opencode.ai/console/api/billing/status`          | Enter via `/quota add` | OpenCode Zen pay-as-you-go balance (`balanceMicroCents / 1e8`). This is a Console endpoint requiring a Console session/read token and `x-org-id` (workspace ID, prompted when adding). Standard inference-only Zen API keys may get 401/403 — an upstream limitation |
| `deepseek`           | balance                         | `api.deepseek.com/user/balance`                   | Enter via `/quota add` | Preset displays CNY `¥`; for USD accounts change `currency` to `$` in config                                                                                                                                                                                         |
| `moonshot`           | balance                         | `api.moonshot.cn/v1/users/me/balance`             | Enter via `/quota add` | Kimi Open Platform (pay-as-you-go), not Kimi Code subscription                                                                                                                                                                                                       |
| `moonshot-intl`      | balance                         | `api.moonshot.ai/v1/users/me/balance`             | Enter via `/quota add` | Kimi Open Platform international (USD)                                                                                                                                                                                                                               |
| `stepfun`            | balance                         | `api.stepfun.com/v1/accounts`                     | Enter via `/quota add` | StepFun (CNY)                                                                                                                                                                                                                                                        |
| `stepfun-intl`       | balance                         | `api.stepfun.ai/v1/accounts`                      | Enter via `/quota add` | StepFun international (USD)                                                                                                                                                                                                                                          |
| `openrouter`         | label / monthly usage / balance | `openrouter.ai/api/v1/key`                        | Enter via `/quota add` | Works with a normal API key; reflects only this key's own limit                                                                                                                                                                                                      |
| `openrouter-credits` | balance                         | `openrouter.ai/api/v1/credits`                    | Enter via `/quota add` | Balance = `total_credits - total_usage`; upstream expects a management key or admin-created key                                                                                                                                                                      |
| `siliconflow`        | name / balance                  | `api.siliconflow.cn/v1/user/info`                 | Enter via `/quota add` | The CN legacy endpoint was officially retired on 2026-08-14 and may not work                                                                                                                                                                                         |
| `siliconflow-intl`   | name / balance                  | `api.siliconflow.com/v1/user/info`                | Enter via `/quota add` | International (USD)                                                                                                                                                                                                                                                  |
| `novita`             | balance                         | `api.novita.ai/openapi/v1/billing/balance/detail` | Enter via `/quota add` | `availableBalance` is in 1/10000 USD; converted automatically                                                                                                                                                                                                        |
| `ppio`               | balance                         | `api.ppio.com/openapi/v1/billing/balance/detail`  | Enter via `/quota add` | PPIO; same unit conversion as Novita                                                                                                                                                                                                                                 |
| `ai302`              | balance                         | `api.302.ai/dashboard/balance`                    | Enter via `/quota add` | 302.AI requires balance-query permission enabled on the key; 1 PTC = 1 USD                                                                                                                                                                                           |
| `api2d`              | points                          | `oa.api2d.net/dashboard/billing/credit_grants`    | Enter via `/quota add` | Displays `total_available`                                                                                                                                                                                                                                           |

### Subscription plans / quota windows

| preset           | Shows                  | Endpoint                                                      | Key                    | Notes                                                                                                                                                      |
| ---------------- | ---------------------- | ------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `opencode-go`    | 5h / week / month      | `opencode.ai/inference/go/v1/usage`                           | Enter via `/quota add` | OpenCode Go / Go Plus / Go Teams; use the subscriber's personal API key or service account key; returns used percentages                                   |
| `glm`            | plan level / 5h / week | `open.bigmodel.cn/api/monitor/usage/quota/limit`              | Enter via `/quota add` | Zhipu GLM Coding Plan; preset matches `unit=3` (5h) and `unit=6` (weekly), and sends the raw key as `Authorization`                                        |
| `glm-intl`       | plan level / 5h / week | `api.z.ai/api/monitor/usage/quota/limit`                      | Enter via `/quota add` | Z.ai international                                                                                                                                         |
| `kimi-code`      | 5h / week / month      | `api.kimi.com/coding/v1/usages`                               | Enter via `/quota add` | Requires a Kimi Code `sk-kimi-...` key, not an Open Platform pay-as-you-go key; preset supports both old and new response shapes and includes `User-Agent` |
| `kimi-code-intl` | 5h / week / month      | `api.kimi.ai/coding/v1/usages`                                | Enter via `/quota add` | Kimi Code international                                                                                                                                    |
| `minimax`        | 5h / week              | `api.minimaxi.com/backend/account/token_plan/remains_percent` | Enter via `/quota add` | MiniMax M Plan / Token Plan subscription key; regular pay-as-you-go keys do not work                                                                       |
| `minimax-intl`   | 5h / week              | `api.minimax.io/backend/account/token_plan/remains_percent`   | Enter via `/quota add` | MiniMax international                                                                                                                                      |

> Notes:
>
> - The documented OpenCode Go usage endpoint is `https://opencode.ai/inference/go/v1/usage` (older builds also use the alias `/zen/go/v1/usage`; if you get a 404, change `url` to that).
> - OpenCode Zen balance is not exposed to standard inference-only API keys upstream; the preset uses Console `billing/status` and asks for a Console session/read token and `x-org-id` (workspace ID) when adding. For Go subscriptions only, use the `opencode-go` preset.
> - The quota endpoints for `GLM Coding Plan`, `Kimi Code`, and `MiniMax M Plan` are not fully versioned public APIs and fields may change; the panel only shows windows actually returned by the API, hiding missing ones (e.g. new Kimi plans have no weekly quota, MiniMax Scale has no 5h window). If fields change, edit the `fields` mapping in `quota.json`.
> - `examples/` contains ready-to-copy config examples.

## UI language

The plugin UI supports Chinese / English / Japanese:

- By default it follows your system locale (`LANG` / `LC_ALL` / `LC_MESSAGES`: `zh-*` → Chinese, `ja-*` → Japanese, otherwise English)
- You can force a language with the environment variable `OPENCODE_QUOTA_LANG=zh`, `OPENCODE_QUOTA_LANG=en`, or `OPENCODE_QUOTA_LANG=ja`
- Or configure it with OpenCode plugin options:

```json
{
  "plugins": [
    {
      "package": "opencode-quota",
      "options": { "language": "en" }
    }
  ]
}
```

## Configuration

Config file locations (in priority order):

1. File specified by the `OPENCODE_QUOTA_CONFIG` environment variable
2. `~/.config/opencode/quota.jsonc`
3. `~/.config/opencode/quota.json`

Files support JSONC (comments, trailing commas). **When no config file exists, no provider is added automatically** and no existing keys are read; the panel prompts you to use `/quota add`, which writes `quota.json`.

### Multi-provider format

```jsonc
{
  "sources": [
    { "preset": "deepseek" },
    { "preset": "openrouter-credits" },
    {
      "title": "My Relay",
      "url": "https://example.com/api/usage",
      "auth": { "type": "bearer", "key": "{env:RELAY_API_KEY}" },
      "fields": { "balance": "data.balance" },
    },
  ],
}
```

The older single-provider format (top-level `preset` / `title` / `url` / `fields`, etc.) remains fully compatible and is treated as a single provider. `sources: []` means no providers configured.

### Custom single-provider fields

```jsonc
{
  "title": "My Relay",
  "url": "https://example.com/api/usage",
  "method": "GET",
  "headers": { "X-Custom": "value" },
  "auth": {
    "type": "bearer", // bearer | header | query | none
    "name": "Authorization", // header/query name, optional
    "value": "Bearer {key}", // optional template; {key} is replaced with the real key
    "key": "{env:MYPROVIDER_API_KEY}", // literal key, or your own {env:VAR_NAME}
  },
  "fields": {
    "plan": "data.plan",
    "used5h": "data.used_5h_pct", // used percent 0-100
    "used7d": { "used": "data.cost_7d", "limit": "data.limit_7d" },
    "usedMonth": { "remaining": "data.left", "total": "data.total" },
    "resets5h": "data.resets_5h_at",
    "resets7d": "data.resets_7d_at",
    "periodEnd": "data.period_end",
    "balance": "data.balance",
  },
  "balanceScale": 1, // displayed amount = raw value / balanceScale; use 1000000 for micro units
  "currency": "$", // amount prefix
}
```

Field mapping capabilities:

- **Paths**: dot-separated, supporting array indexes such as `balance_infos[0].total_balance`.
- **Percentage fields** (`used5h` / `used7d` / `usedMonth`) accept one rule or an array tried in order:
  - `"path"`: value itself is a used percentage (0-100; strings like `"8%"` also work)
  - `{ "path": "data.ratio", "scale": 100 }`: read value then multiply by `scale`
  - `{ "used": "path", "limit": "path" }`: compute `used / limit * 100`
  - `{ "remaining": "path", "total": "path" }`: compute `(1 - remaining / total) * 100`
  - `{ "find": "data.limits", "where": { "type": ["CREDIT_LIMIT", "TOKENS_LIMIT"], "unit": 3 }, "value": "percentage", "scale": 1 }`: pick the first matching item from an array (`where` values may be a single value or an array)
- **Text fields** (`plan` / reset times): paths, `find` rules, or arrays that pick the first available value. Reset times accept ISO strings, second, or millisecond timestamps.
- **Balance**: paths, `find` rules, or `{ "subtract": "data.total_credits", "minus": "data.total_usage" }` to compute a difference.
- **Missing values are hidden**: plans without 5h/week limits or pay-as-you-go accounts with only balance won't show empty placeholder rows.
- **Headers** support `{key}` and `{env:VAR_NAME}`; missing preset headers are prompted when using `/quota add`.
- **Key source**: plugin config/environment first, then matching or same-host provider keys from OpenCode `opencode.json(c)` and `auth.json`.
- Changes to `quota.json` take effect on the next automatic or manual refresh; no restart needed.

## Custom provider modules and SDK

Every built-in provider is an independent module under `src/providers/`, registered into `ProviderRegistry` through `defineProvider`; providers can be registered, unloaded, and reloaded independently. Custom modules can be listed in `quota.json`:

```jsonc
{
  "modules": ["./my-providers/demo.ts"],
  "sources": [{ "preset": "demo" }],
}
```

Removing an entry from `modules` unloads its providers on the next refresh. See [docs/providers.md](./docs/providers.md) for the full interface; `defineProvider` and field helpers are also exported from `opencode-quota/provider-sdk`.

## Plan differences and pay-as-you-go accounts

- The panel **only shows rows whose values actually exist in the API response**; null, empty, or missing fields are hidden instead of showing empty placeholder bars.
- **Plans without 5h or weekly limits**: keep the preset as is, or delete `fields.used5h` / `fields.used7d`; either works.
- **Pay-as-you-go / top-up accounts**: configure only `balance` to show just the balance; see `examples/balance-only.json`. Built-in `deepseek`, `moonshot`, `stepfun`, `novita`, `ppio`, etc. are balance-only.
- If none of the mapped fields resolve to a value, the panel shows "暂无可显示的额度数据", usually meaning the field mapping doesn't match the API response.
- Multiple configured providers each get their own block; one provider failing does not affect others.

## Coexisting with other sidebar plugins

- The panel is mounted via `before` on `sidebar.content`, pinned at the top of the right sidebar; even if other plugins add lots of content, it won't be pushed out of view at the bottom of the scroll area.
- The panel sets `flexShrink: 0` and renders as a normal block at its natural height — it doesn't overlap or get squashed by other plugins.
- If another plugin uses `replace` on `sidebar.content`, `before` still renders, so this panel won't be overwritten.
- The panel never replaces or modifies other plugins' content; other entries remain and the sidebar scrolls normally.

## File structure

```
opencode-quota/
├── package.json
├── index.ts / tui.tsx   # thin server / TUI entries
├── src/
│   ├── core/            # config, fields, auth, OpenCode context, HTTP, i18n, registry
│   ├── providers/       # one module per provider + index.ts
│   ├── tui/             # controller, components, plugin entry
│   ├── provider-sdk.ts  # provider extension API
│   └── server.ts
├── docs/providers.md    # provider API documentation
├── tests/               # vitest unit/integration tests and benchmarks
├── examples/            # config examples
├── README*.md
└── LICENSE
```

## Development

```bash
bun install
bun run check   # tsc --noEmit + eslint . + vitest run
bun run bench   # vitest bench
bun run format  # prettier --write .
```

## Uninstall

Delete `~/.config/opencode/plugins/quota` (and optionally `~/.config/opencode/quota.json`), or run `opencode plugin remove opencode-quota` if installed via `opencode plugin add`.

## Security

Never commit real API keys to a public repository. If `quota.json` contains a plaintext key, don't share that file; using your own `{env:VAR_NAME}` is recommended.

## License

[MIT](./LICENSE)
