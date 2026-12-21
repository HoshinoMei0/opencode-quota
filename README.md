# OpenCode 额度插件（通用版）

**中文** | [English](./README.en.md) | [日本語](./README.ja.md)

一个 OpenCode TUI 侧边栏插件：显示当前 API 服务商的额度 / 余额，每分钟自动刷新，支持同时添加多个服务商，也可以输入 `/quota` 相关命令在界面里增删服务商，不用手动编辑配置。

它源自 OpenKodo 额度插件，但**不绑定 OpenKodo**：内置了一批常见服务商 preset，也支持通过 `/quota add custom` 添加任意自定义接口。不写配置时面板为空，用 `/quota add` 选择服务商并填写密钥后即可使用。

## 安装

### 方式一：OpenCode 原生插件命令（推荐）

```bash
opencode plugin add github:HoshinoMei0/opencode-quota
```

之后用 OpenCode 自带命令管理：

```bash
opencode plugin list
opencode plugin check
opencode plugin update opencode-quota
opencode plugin remove opencode-quota
```

也可以手动把包名加到 `~/.config/opencode/cli.json`（或 `opencode.json`）：

```json
{
  "plugins": ["opencode-quota"]
}
```

> 注意：仓库里有 `package.json`，所以 OpenCode 会把 `opencode-quota` 当成标准插件包安装；更新仓库后执行 `opencode plugin update`，然后 `/reload` 或重开 TUI 即可。

### 方式二：手动放进全局插件目录

插件由薄入口 `tui.tsx` 和 `src/` 下的模块组成（`core` / `providers` / `tui`），不需要构建，也不需要改 `opencode.json`。

#### git clone（更新方便）

```bash
mkdir -p ~/.config/opencode/plugins
git clone https://github.com/HoshinoMei0/opencode-quota.git ~/.config/opencode/plugins/quota
```

更新时：

```bash
git -C ~/.config/opencode/plugins/quota pull
```

#### 从 GitHub 下载 ZIP

1. 打开仓库页面，点 **Code → Download ZIP**；
2. 解压，把里面的仓库目录复制/重命名为：
   ```
   ~/.config/opencode/plugins/quota
   ```
3. 确认最终路径是 `~/.config/opencode/plugins/quota/tui.tsx`（不要多套一层目录）。

也可以用命令：

```bash
mkdir -p ~/.config/opencode/plugins
cp -r opencode-quota-main ~/.config/opencode/plugins/quota
ls ~/.config/opencode/plugins/quota/tui.tsx
```

### 首次配置

1. 打开 OpenCode，执行 `/reload`（或重开 TUI）；
2. 输入 `/quota-add` 或 `/quota add`，选择服务商（例如 OpenKodo、DeepSeek），按提示填写 API Key；
3. 侧边栏会出现额度面板，`/quota list` 可以查看已添加的服务商和密钥状态。

> 删除 `~/.config/opencode/plugins/quota` 目录即可卸载。

## 命令

在 OpenCode 输入框里输入。输入 `/quota` 时补全列表会提示 `/quota-add`、`/quota-remove`、`/quota-list`、`/quota-refresh`、`/quota-help` 等快捷命令；侧边栏面板底部也有一行命令提示，命令面板里也有对应的中文命令：

| 命令                         | 快捷命令                     | 说明                                                              |
| ---------------------------- | ---------------------------- | ----------------------------------------------------------------- |
| `/quota`                     | `/quota-refresh`             | 立即刷新所有已配置的服务商                                        |
| `/quota add`                 | `/quota-add`                 | 弹出选择列表：内置常见服务商 + 「自定义服务商…」                  |
| `/quota add <preset>`        | `/quota-add <preset>`        | 直接添加内置 preset，例如 `/quota add deepseek`、`/quota add glm` |
| `/quota add custom`          | `/quota-add custom`          | 交互式问答添加自定义服务商（无需手改配置）                        |
| `/quota remove`              | `/quota-remove`              | 弹窗选择要移除的已配置服务商                                      |
| `/quota remove <序号或名称>` | `/quota-remove <序号或名称>` | 直接移除，例如 `/quota remove 2`、`/quota remove deepseek`        |
| `/quota list`                | `/quota-list`                | 查看当前已配置的服务商和配置文件路径                              |
| `/quota help`                | `/quota-help`                | 查看命令帮助                                                      |

> 命令面板里分别有「添加额度服务商」「移除额度服务商」「查看已添加的额度服务商」「刷新额度」「额度插件命令帮助」等条目，不记参数也能用。

说明：

- 没有配置文件时不会自动出现任何服务商；面板提示「未添加服务商，输入 /quota add 添加」，`/quota list` 也显示当前没有配置。用 `/quota add openkodo`（或其它 preset / custom）填写后会把列表写入 `~/.config/opencode/quota.json`，里面只包含你显式添加的服务商。
- 如果刚替换插件文件后命令行为不符合预期，在 OpenCode 里执行 `/reload` 或重开 TUI 让插件重新加载。
- 用 `/quota add <preset>` 添加服务商时，会弹窗让你填写 API Key（可填 `{env:变量名}`，留空则稍后填写；再次 `/quota add <同名 preset>` 可以更新 Key），密钥只保存在 `~/.config/opencode/quota.json` 里。
- Key 解析顺序：插件配置里的 `auth.key` → 环境变量（provider 的 `auth.env` 和 `<PROVIDER>_API_KEY`）→ OpenCode `opencode.json(c)` 里对应 provider 的 Key → OpenCode `auth.json` → OpenCode 配置里同域名的 provider Key。
- 添加/移除命令会重写 `quota.json`（JSON 格式）；如果文件里写过 JSONC 注释，重写后注释不会保留。
- 添加或移除后插件会自动重新加载并刷新额度。

### 自定义服务商向导（`/quota add custom`）

向导会依次询问：类型（仅余额 / 额度窗口）、名称、URL、API Key（可直接填，或写 `{env:变量名}`，留空表示不需要认证）、字段路径等。

- **仅余额**：询问余额字段路径、金额前缀（默认 `$`）、金额除数（默认 `1`；接口以 1/10000 为单位就填 `10000`）。
- **额度窗口**：询问 5 小时 / 周 / 月的「已用百分比」字段路径（0-100，留空跳过，至少填一个），再可选填余额字段。
- 向导里的认证只支持 Bearer 或无认证；需要自定义 header / query 认证、复杂字段映射、重置时间字段时，仍然可以直接编辑 `quota.json`（格式见下）。

## 内置 preset

### 余额 / 按量付费

| preset               | 显示内容             | 接口                                              | 密钥                   | 备注                                                                                                                                                                                                                   |
| -------------------- | -------------------- | ------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openkodo`           | 5h / 周 / 月 / 余额  | `api.openkodo.ai/api/plugin/usage`                | 通过 `/quota add` 填写 | 原版 OpenKodo 接口；添加时会提示填写 Key                                                                                                                                                                               |
| `opencode`           | 模式 / 余额          | `opencode.ai/console/api/billing/status`          | 通过 `/quota add` 填写 | OpenCode Zen（本尊按量余额）；`balanceMicroCents / 1e8`。余额接口目前是 Console 接口，需要 Console 会话/读 Token 和 `x-org-id`（工作区 ID，添加时会弹窗让你填）；普通仅推理 Zen API Key 可能返回 401/403，这是上游限制 |
| `deepseek`           | 余额                 | `api.deepseek.com/user/balance`                   | 通过 `/quota add` 填写 | 预设按人民币显示 `¥`；美元账户可在配置里把 `currency` 改 `$`                                                                                                                                                           |
| `moonshot`           | 余额                 | `api.moonshot.cn/v1/users/me/balance`             | 通过 `/quota add` 填写 | Kimi 开放平台（按量付费），不是 Kimi Code 套餐                                                                                                                                                                         |
| `moonshot-intl`      | 余额                 | `api.moonshot.ai/v1/users/me/balance`             | 通过 `/quota add` 填写 | Kimi 开放平台国际站（USD）                                                                                                                                                                                             |
| `stepfun`            | 余额                 | `api.stepfun.com/v1/accounts`                     | 通过 `/quota add` 填写 | StepFun 阶跃星辰（CNY）                                                                                                                                                                                                |
| `stepfun-intl`       | 余额                 | `api.stepfun.ai/v1/accounts`                      | 通过 `/quota add` 填写 | StepFun 国际站（USD）                                                                                                                                                                                                  |
| `openrouter`         | 标签 / 月用量 / 余额 | `openrouter.ai/api/v1/key`                        | 通过 `/quota add` 填写 | 普通 API Key 可用，只反映这个 Key 自己的限额                                                                                                                                                                           |
| `openrouter-credits` | 余额                 | `openrouter.ai/api/v1/credits`                    | 通过 `/quota add` 填写 | 余额 = `total_credits - total_usage`；官方要求 management key 或管理员创建的 key                                                                                                                                       |
| `siliconflow`        | 名称 / 余额          | `api.siliconflow.cn/v1/user/info`                 | 通过 `/quota add` 填写 | 国内站旧接口官方已宣布 2026-08-14 停服，可能不可用                                                                                                                                                                     |
| `siliconflow-intl`   | 名称 / 余额          | `api.siliconflow.com/v1/user/info`                | 通过 `/quota add` 填写 | 国际站（USD）                                                                                                                                                                                                          |
| `novita`             | 余额                 | `api.novita.ai/openapi/v1/billing/balance/detail` | 通过 `/quota add` 填写 | `availableBalance` 单位为 1/10000 USD，已自动换算                                                                                                                                                                      |
| `ppio`               | 余额                 | `api.ppio.com/openapi/v1/billing/balance/detail`  | 通过 `/quota add` 填写 | PPIO 派欧云，单位换算同 Novita                                                                                                                                                                                         |
| `ai302`              | 余额                 | `api.302.ai/dashboard/balance`                    | 通过 `/quota add` 填写 | 302.AI 需要在 Key 权限里开启余额查询；1 PTC = 1 USD                                                                                                                                                                    |
| `api2d`              | 点数                 | `oa.api2d.net/dashboard/billing/credit_grants`    | 通过 `/quota add` 填写 | 显示 `total_available`                                                                                                                                                                                                 |

### 套餐 / 额度窗口

| preset           | 显示内容           | 接口                                                          | 密钥                   | 备注                                                                                                       |
| ---------------- | ------------------ | ------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `opencode-go`    | 5h / 周 / 月       | `opencode.ai/inference/go/v1/usage`                           | 通过 `/quota add` 填写 | OpenCode Go / Go Plus / Go Teams；使用订阅者的 personal API key 或 service account key，返回的是已用百分比 |
| `glm`            | 套餐等级 / 5h / 周 | `open.bigmodel.cn/api/monitor/usage/quota/limit`              | 通过 `/quota add` 填写 | 智谱 GLM Coding Plan；预设已按 `unit=3`（5h）和 `unit=6`（周）匹配，并用裸 Key 作为 `Authorization`        |
| `glm-intl`       | 套餐等级 / 5h / 周 | `api.z.ai/api/monitor/usage/quota/limit`                      | 通过 `/quota add` 填写 | Z.ai 国际站                                                                                                |
| `kimi-code`      | 5h / 周 / 月       | `api.kimi.com/coding/v1/usages`                               | 通过 `/quota add` 填写 | 需要 Kimi Code 的 `sk-kimi-...` Key，不是开放平台按量 Key；预设兼容新旧两种返回并自带 `User-Agent`         |
| `kimi-code-intl` | 5h / 周 / 月       | `api.kimi.ai/coding/v1/usages`                                | 通过 `/quota add` 填写 | Kimi Code 国际站                                                                                           |
| `minimax`        | 5h / 周            | `api.minimaxi.com/backend/account/token_plan/remains_percent` | 通过 `/quota add` 填写 | MiniMax M Plan / Token Plan 订阅 Key；普通按量 Key 不可用                                                  |
| `minimax-intl`   | 5h / 周            | `api.minimax.io/backend/account/token_plan/remains_percent`   | 通过 `/quota add` 填写 | MiniMax 国际站                                                                                             |

> 说明：
>
> - OpenCode Go 用量接口是官方文档公开的 `https://opencode.ai/inference/go/v1/usage`（本机旧版本也使用 `/zen/go/v1/usage` 别名，如果遇到 404 可以把 `url` 改成这个）。
> - OpenCode Zen 余额目前上游没有开放给普通仅推理 API Key 的公开接口，预设使用的是 Console 的 `billing/status`；添加 `opencode` preset 时会让你填写 Console 会话/读 Token 和 `x-org-id`（工作区 ID）。如果只配置了 Go 订阅，请用 `opencode-go` preset。
> - `GLM Coding Plan`、`Kimi Code`、`MiniMax M Plan` 的额度接口不是完全版本化的公开 API，字段可能随服务商调整；面板只显示接口实际返回的窗口，缺失的窗口（例如新版 Kimi 没有周额度、MiniMax Scale 没有 5h 窗口）会自动隐藏。若字段变化，可以改 `quota.json` 里的 `fields` 映射。
> - `examples/` 里放了几个现成的配置示例，可以直接复制使用。

## 界面语言

插件界面支持中文 / English / 日本語：

- 默认根据系统语言环境自动选择（`LANG` / `LC_ALL` / `LC_MESSAGES`：`zh-*` → 中文，`ja-*` → 日本語，其他 → English）
- 也可以设置环境变量强制指定：`OPENCODE_QUOTA_LANG=zh`、`OPENCODE_QUOTA_LANG=en` 或 `OPENCODE_QUOTA_LANG=ja`
- 使用 OpenCode 插件选项也可以指定：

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

## 配置文件

配置文件位置（按优先级）：

1. 环境变量 `OPENCODE_QUOTA_CONFIG` 指定的文件
2. `~/.config/opencode/quota.jsonc`
3. `~/.config/opencode/quota.json`

文件支持 JSONC（注释、尾逗号）。**配置文件不存在时不会自动添加任何服务商**，也不读取任何已有 Key；面板会提示使用 `/quota add` 添加，添加后写入 `quota.json`。

### 多服务商格式

```jsonc
{
  "sources": [
    { "preset": "deepseek" },
    { "preset": "openrouter-credits" },
    {
      "title": "我的中转站",
      "url": "https://example.com/api/usage",
      "auth": { "type": "bearer", "key": "{env:RELAY_API_KEY}" },
      "fields": { "balance": "data.balance" },
    },
  ],
}
```

旧的单服务商格式（顶层直接写 `preset` / `title` / `url` / `fields` 等）仍然完全兼容，会被当作只有一个服务商。`sources: []` 表示不配置任何服务商，面板会提示用 `/quota add` 添加。

### 自定义单个服务商字段

```jsonc
{
  "title": "我的中转站",
  "url": "https://example.com/api/usage",
  "method": "GET",
  "headers": { "X-Custom": "value" },
  "auth": {
    "type": "bearer", // bearer | header | query | none
    "name": "Authorization", // header/query 的名字，可选
    "value": "Bearer {key}", // 可选模板，{key} 会替换为真实 key
    "key": "{env:MYPROVIDER_API_KEY}", // 直接写 key，或你自己写 {env:变量名}
  },
  "fields": {
    "plan": "data.plan",
    "used5h": "data.used_5h_pct", // 已用百分比 0-100
    "used7d": { "used": "data.cost_7d", "limit": "data.limit_7d" },
    "usedMonth": { "remaining": "data.left", "total": "data.total" },
    "resets5h": "data.resets_5h_at",
    "resets7d": "data.resets_7d_at",
    "periodEnd": "data.period_end",
    "balance": "data.balance",
  },
  "balanceScale": 1, // 显示金额 = 原始值 / balanceScale；微单位可写 1000000
  "currency": "$", // 金额前缀
}
```

字段映射能力：

- **路径**：点号分隔，支持数组下标，例如 `balance_infos[0].total_balance`。
- **百分比字段**（`used5h` / `used7d` / `usedMonth`）可写单个规则，也可写数组按顺序尝试，支持：
  - `"path"`：字段本身就是已用百分比（0-100，也兼容 `"8%"` 这种字符串）
  - `{ "path": "data.ratio", "scale": 100 }`：先取值再乘以 `scale`（例如 0-1 比例转百分比）
  - `{ "used": "path", "limit": "path" }`：按 `used / limit * 100` 计算
  - `{ "remaining": "path", "total": "path" }`：按 `(1 - remaining / total) * 100` 计算
  - `{ "find": "data.limits", "where": { "type": ["CREDIT_LIMIT", "TOKENS_LIMIT"], "unit": 3 }, "value": "percentage", "scale": 1 }`：从数组里挑出满足条件的第一项再取值（`where` 的值可以写单个值或数组）
- **文本字段**（`plan` / 重置时间）：支持路径、`find` 规则，或数组按顺序取第一个有值的。重置时间支持 ISO 字符串、秒级或毫秒级时间戳。
- **余额**：支持路径、`find` 规则，或 `{ "subtract": "data.total_credits", "minus": "data.total_usage" }` 计算差值。
- **没有返回值的字段自动隐藏**：没有 5h/周限额的套餐、直购账号只配了余额时，不会出现空占位行。
- **请求头**支持 `{key}` 和 `{env:变量名}`；预设缺少的 header 会在 `/quota add` 时弹窗补填。
- **Key 来源**：优先使用插件配置/环境变量，其次从 OpenCode 自身的 `opencode.json(c)`、`auth.json` 读取对应或同域名的 provider Key。
- 修改 `quota.json` 后下一次自动/手动刷新就会生效，无需重启。

## 自定义 Provider 模块与 SDK

每个内置 provider 都是 `src/providers/` 下的独立模块，通过 `defineProvider` 注册到 `ProviderRegistry`，可以独立注册、卸载和重载。自定义模块可写在 `quota.json` 的 `modules` 中：

```jsonc
{
  "modules": ["./my-providers/demo.ts"],
  "sources": [{ "preset": "demo" }],
}
```

从 `modules` 移除后，下次刷新会自动卸载对应 provider。完整接口见 [docs/providers.md](./docs/providers.md)，也可以从 `opencode-quota/provider-sdk` 导入 `defineProvider` 和字段解析工具。

## 套餐差异与直购账号

- 面板**只显示接口实际返回了数值的行**：某个限额字段返回 `null`、空值或不存在时会自动隐藏，不会出现空的占位进度条。
- **没有 5h 或周限额的套餐**：可以直接沿用 preset，不用删配置；也可以手动删掉 `fields.used5h` / `fields.used7d`，效果一样。
- **直购 / 按量付费账号**：只配置 `balance` 即可只显示余额，参考 `examples/balance-only.json`。内置的 `deepseek`、`moonshot`、`stepfun`、`novita`、`ppio` 等本身就是纯余额展示。
- 如果所有映射字段都没有取到值，面板会显示「暂无可显示的额度数据」，通常是对应的字段映射和接口实际返回不一致。
- 同一账号里同时配置多个服务商时，每个服务商单独显示自己的区块，某个服务商失败不会影响其他服务商。

## 和多个侧栏插件共存

- 面板挂在 `sidebar.content` 的 `before` 位置，固定在右侧栏内容最上方；即使其他插件往右侧栏加了很多内容，也不会被挤到滚动区底部看不见。
- 面板关闭了 flex 收缩（`flexShrink: 0`），按自身内容高度显示，不和其他插件重叠，也不会被压缩。
- 如果其他插件用 `replace` 接管了 `sidebar.content`，`before` 仍然会显示，不会被覆盖掉。
- 面板本身不会替换或修改其他插件的内容，其他插件原有的追加项照常显示，整个右侧栏可正常滚动。

## 文件结构

```
opencode-quota/
├── package.json
├── index.ts / tui.tsx   # 薄入口（server / TUI）
├── src/
│   ├── core/            # 配置、字段解析、认证、OpenCode 配置、HTTP、i18n、注册表
│   ├── providers/       # 每个 provider 一个独立模块 + index.ts
│   ├── tui/             # 控制器、组件、插件入口
│   ├── provider-sdk.ts  # Provider 扩展 API
│   └── server.ts
├── docs/providers.md    # Provider API 文档
├── tests/               # vitest 单元/集成测试与 bench 基准测试
├── examples/            # 配置示例
├── README*.md
└── LICENSE
```

## 开发

```bash
bun install
bun run check   # tsc --noEmit + eslint . + vitest run
bun run bench   # vitest bench
bun run format  # prettier --write .
```

## 卸载

删除 `~/.config/opencode/plugins/quota` 目录即可（配置文件 `~/.config/opencode/quota.json` 也可一并删除）。

## 安全提示

不要把真实 API Key 提交到公开仓库；`quota.json` 里如果写了明文 Key，注意不要分享该文件，推荐用自己配置的 `{env:变量名}`。

## License

[MIT](./LICENSE)
