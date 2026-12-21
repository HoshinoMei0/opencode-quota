# OpenCode クォータプラグイン（汎用版）

[中文](./README.md) | [English](./README.en.md) | **日本語**

OpenCode の TUI サイドバーに API プロバイダーのクォータ / 残高を表示するプラグインです。1 分ごとに自動更新され、複数プロバイダーを同時に追加でき、`/quota` 関連コマンドで UI からプロバイダーを追加 / 削除できるので、設定ファイルを手で編集する必要はありません。

OpenKodo クォータプラグインを元にしていますが、**OpenKodo に依存しません**。よく使われるプロバイダーの preset を内蔵し、`/quota add custom` で任意のカスタム API も追加できます。設定ファイルがない場合、パネルは空で、`/quota add` からプロバイダーを選んで API Key を入力して使います。

## インストール

### 方法 1：OpenCode 標準のプラグインコマンド（推奨）

```bash
opencode plugin add github:HoshinoMei0/opencode-quota
```

OpenCode 標準のコマンドで管理できます：

```bash
opencode plugin list
opencode plugin check
opencode plugin update opencode-quota
opencode plugin remove opencode-quota
```

`~/.config/opencode/cli.json`（または `opencode.json`）に手動でパッケージ名を追加しても使えます：

```json
{
  "plugins": ["opencode-quota"]
}
```

> 注意：リポジトリに `package.json` があるため、OpenCode は `opencode-quota` を通常のプラグインパッケージとしてインストールします。更新後は `opencode plugin update` を実行し、OpenCode で `/reload` するか TUI を再起動してください。

### 方法 2：グローバルプラグインディレクトリへ手動配置

プラグインは薄いエントリ（`tui.tsx` / `index.ts`）と `src/` 配下のモジュール（`core` / `providers` / `tui`）で構成されます。ビルド不要で、`opencode.json` の変更も不要です。

#### git clone（更新が楽）

```bash
mkdir -p ~/.config/opencode/plugins
git clone https://github.com/HoshinoMei0/opencode-quota.git ~/.config/opencode/plugins/quota
```

更新する場合：

```bash
git -C ~/.config/opencode/plugins/quota pull
```

#### GitHub から ZIP をダウンロード

1. リポジトリページで **Code → Download ZIP** をクリック；
2. 解凍し、中のリポジトリフォルダを以下へコピー / リネーム：
   ```
   ~/.config/opencode/plugins/quota
   ```
3. 最終パスが `~/.config/opencode/plugins/quota/tui.tsx` であることを確認（余計な階層を作らないこと）。

コマンドで行う場合：

```bash
mkdir -p ~/.config/opencode/plugins
cp -r opencode-quota-main ~/.config/opencode/plugins/quota
ls ~/.config/opencode/plugins/quota/tui.tsx
```

### 初回設定

1. OpenCode を開き `/reload` を実行（または TUI を再起動）；
2. `/quota-add` または `/quota add` を入力し、プロバイダー（OpenKodo、DeepSeek など）を選択して、API Key を入力；
3. サイドバーにクォータパネルが表示されます。`/quota list` で追加済みのプロバイダーとキーの状態を確認できます。

> 手動配置した場合、`~/.config/opencode/plugins/quota` ディレクトリを削除すればアンインストールできます。

## コマンド

OpenCode の入力欄で入力します。`/quota` と入力すると補完候補に `/quota-add`、`/quota-remove`、`/quota-list`、`/quota-refresh`、`/quota-help` などが表示されます。サイドバーパネル下部にもコマンドのヒントがあり、コマンドパレットにも対応する項目があります。

| コマンド                         | ショートカット                   | 説明                                                                |
| -------------------------------- | -------------------------------- | ------------------------------------------------------------------- |
| `/quota`                         | `/quota-refresh`                 | 設定済みの全プロバイダーを今すぐ更新                                |
| `/quota add`                     | `/quota-add`                     | 選択ダイアログを開く：内蔵プロバイダー + 「カスタムプロバイダー…」  |
| `/quota add <preset>`            | `/quota-add <preset>`            | 内蔵 preset を直接追加。例：`/quota add deepseek`、`/quota add glm` |
| `/quota add custom`              | `/quota-add custom`              | 対話形式でカスタムプロバイダーを追加（設定編集不要）                |
| `/quota remove`                  | `/quota-remove`                  | 設定済みプロバイダーを選択して削除                                  |
| `/quota remove <番号または名前>` | `/quota-remove <番号または名前>` | 直接削除。例：`/quota remove 2`、`/quota remove deepseek`           |
| `/quota list`                    | `/quota-list`                    | 設定済みプロバイダーと設定ファイルのパスを表示                      |
| `/quota help`                    | `/quota-help`                    | コマンドヘルプを表示                                                |

> コマンドパレットには「プロバイダー追加」「プロバイダー削除」「一覧表示」「更新」「ヘルプ」などの個別項目もあります。

説明：

- 設定ファイルがない場合、プロバイダーは自動表示されません。パネルには「未添加服务商，输入 /quota add 添加」と表示され、`/quota list` も未設定と表示します。`/quota add openkodo`（または他の preset / custom）で追加すると、`~/.config/opencode/quota.json` に書き込まれ、明示的に追加したプロバイダーのみが含まれます。
- プラグインファイルを置き換えた直後に挙動がおかしい場合は、OpenCode で `/reload` を実行するか TUI を再起動してください。
- `/quota add <preset>` で追加すると API Key の入力ダイアログが出ます（`{env:変数名}` も入力可能、空欄なら後で設定可。同じ preset をもう一度 `/quota add` すると Key を更新できます）。キーは `~/.config/opencode/quota.json` にのみ保存されます。
- Key の解決順：プラグイン設定の `auth.key` → 環境変数（provider の `auth.env` と `<PROVIDER>_API_KEY`）→ OpenCode `opencode.json(c)` の対応 provider key → OpenCode `auth.json` → 同じホストの OpenCode provider key。
- 追加 / 削除コマンドは `quota.json` を通常の JSON として書き直します。JSONC のコメントは失われます。
- 追加 / 削除後は自動的にリロードして更新します。

### カスタムプロバイダーウィザード（`/quota add custom`）

ウィザードは順に尋ねます：種類（残高のみ / クォータウィンドウ）、名前、URL、API Key（直接入力または `{env:変数名}`、空欄なら認証なし）、フィールドパスなど。

- **残高のみ**：残高フィールドのパス、通貨プレフィックス（既定 `$`）、残高除数（既定 `1`、API が 1/10000 単位なら `10000`）を尋ねます。
- **クォータウィンドウ**：5 時間 / 週 / 月の「使用済み％」フィールドパス（0-100、空欄でスキップ、少なくとも 1 つ必要）を尋ね、そのあと任意で残高フィールドを尋ねます。
- ウィザードの認証は Bearer または認証なしのみ対応です。カスタム header / query 認証、複雑なフィールドマッピング、リセット時刻フィールドが必要な場合は `quota.json` を直接編集してください（形式は下記）。

## 内蔵 preset

### 残高 / 従量課金

| preset               | 表示内容                 | エンドポイント                                    | キー                | 備考                                                                                                                                                                                                                              |
| -------------------- | ------------------------ | ------------------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openkodo`           | 5h / 週 / 月 / 残高      | `api.openkodo.ai/api/plugin/usage`                | `/quota add` で入力 | 元の OpenKodo エンドポイント。追加時に Key 入力あり                                                                                                                                                                               |
| `opencode`           | モード / 残高            | `opencode.ai/console/api/billing/status`          | `/quota add` で入力 | OpenCode Zen の従量残高（`balanceMicroCents / 1e8`）。Console のセッション / 読み取りトークンと `x-org-id`（ワークスペース ID、追加時に入力）が必要。通常の推論専用 Zen API Key では 401/403 になる場合があります（上流側の制限） |
| `deepseek`           | 残高                     | `api.deepseek.com/user/balance`                   | `/quota add` で入力 | preset は人民元 `¥` 表示。USD アカウントは設定の `currency` を `$` に変更                                                                                                                                                         |
| `moonshot`           | 残高                     | `api.moonshot.cn/v1/users/me/balance`             | `/quota add` で入力 | Kimi オープンプラットフォーム（従量課金）。Kimi Code サブスクではありません                                                                                                                                                       |
| `moonshot-intl`      | 残高                     | `api.moonshot.ai/v1/users/me/balance`             | `/quota add` で入力 | Kimi オープンプラットフォーム国際版（USD）                                                                                                                                                                                        |
| `stepfun`            | 残高                     | `api.stepfun.com/v1/accounts`                     | `/quota add` で入力 | StepFun 階躍星辰（CNY）                                                                                                                                                                                                           |
| `stepfun-intl`       | 残高                     | `api.stepfun.ai/v1/accounts`                      | `/quota add` で入力 | StepFun 国際版（USD）                                                                                                                                                                                                             |
| `openrouter`         | ラベル / 月使用量 / 残高 | `openrouter.ai/api/v1/key`                        | `/quota add` で入力 | 通常の API Key で利用可。その Key 自身の上限のみ反映                                                                                                                                                                              |
| `openrouter-credits` | 残高                     | `openrouter.ai/api/v1/credits`                    | `/quota add` で入力 | 残高 = `total_credits - total_usage`。上流は management key または管理者作成の Key を要求                                                                                                                                         |
| `siliconflow`        | 名前 / 残高              | `api.siliconflow.cn/v1/user/info`                 | `/quota add` で入力 | 中国国内版の旧エンドポイントは 2026-08-14 に公式停止済みのため使えない場合があります                                                                                                                                              |
| `siliconflow-intl`   | 名前 / 残高              | `api.siliconflow.com/v1/user/info`                | `/quota add` で入力 | 国際版（USD）                                                                                                                                                                                                                     |
| `novita`             | 残高                     | `api.novita.ai/openapi/v1/billing/balance/detail` | `/quota add` で入力 | `availableBalance` は 1/10000 USD 単位、自動換算                                                                                                                                                                                  |
| `ppio`               | 残高                     | `api.ppio.com/openapi/v1/billing/balance/detail`  | `/quota add` で入力 | PPIO 派欧云、単位換算は Novita と同じ                                                                                                                                                                                             |
| `ai302`              | 残高                     | `api.302.ai/dashboard/balance`                    | `/quota add` で入力 | 302.AI は Key に残高照会権限を付与する必要あり。1 PTC = 1 USD                                                                                                                                                                     |
| `api2d`              | ポイント                 | `oa.api2d.net/dashboard/billing/credit_grants`    | `/quota add` で入力 | `total_available` を表示                                                                                                                                                                                                          |

### サブスクリプション / クォータウィンドウ

| preset           | 表示内容             | エンドポイント                                                | キー                | 備考                                                                                                                            |
| ---------------- | -------------------- | ------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `opencode-go`    | 5h / 週 / 月         | `opencode.ai/inference/go/v1/usage`                           | `/quota add` で入力 | OpenCode Go / Go Plus / Go Teams。契約者の personal API key または service account key を使用、使用済み％を返す                 |
| `glm`            | プラン等級 / 5h / 週 | `open.bigmodel.cn/api/monitor/usage/quota/limit`              | `/quota add` で入力 | Zhipu GLM Coding Plan。`unit=3`（5h）と `unit=6`（週）で照合し、生の Key を `Authorization` に設定                              |
| `glm-intl`       | プラン等級 / 5h / 週 | `api.z.ai/api/monitor/usage/quota/limit`                      | `/quota add` で入力 | Z.ai 国際版                                                                                                                     |
| `kimi-code`      | 5h / 週 / 月         | `api.kimi.com/coding/v1/usages`                               | `/quota add` で入力 | Kimi Code の `sk-kimi-...` Key が必要（オープンプラットフォームの従量 Key ではない）。新旧形式に対応し、`User-Agent` を自動付与 |
| `kimi-code-intl` | 5h / 週 / 月         | `api.kimi.ai/coding/v1/usages`                                | `/quota add` で入力 | Kimi Code 国際版                                                                                                                |
| `minimax`        | 5h / 週              | `api.minimaxi.com/backend/account/token_plan/remains_percent` | `/quota add` で入力 | MiniMax M Plan / Token Plan サブスク Key。通常の従量課金 Key は不可                                                             |
| `minimax-intl`   | 5h / 週              | `api.minimax.io/backend/account/token_plan/remains_percent`   | `/quota add` で入力 | MiniMax 国際版                                                                                                                  |

> 注意：
>
> - OpenCode Go の公式ドキュメントの使用量エンドポイントは `https://opencode.ai/inference/go/v1/usage` です（古いバージョンでは `/zen/go/v1/usage` エイリアスも使用。404 の場合は `url` をそちらに変更）。
> - OpenCode Zen の残高は通常の推論専用 API Key 向けの公開エンドポイントが上流にありません。preset は Console の `billing/status` を使い、追加時に Console のセッション / 読み取りトークンと `x-org-id`（ワークスペース ID）を尋ねます。Go サブスクのみの場合は `opencode-go` preset を使ってください。
> - `GLM Coding Plan`、`Kimi Code`、`MiniMax M Plan` のクォータ API は完全にバージョン化された公開 API ではなく、フィールドが変わる可能性があります。パネルは API が実際に返したウィンドウのみ表示し、欠けているもの（新 Kimi プランの週クォータなし、MiniMax Scale の 5h なしなど）は自動非表示になります。変わった場合は `quota.json` の `fields` を編集してください。
> - `examples/` にコピーしてすぐ使える設定例があります。

## UI 言語

プラグインの UI は中国語 / English / 日本語に対応しています：

- 既定ではシステムのロケールに従います（`LANG` / `LC_ALL` / `LC_MESSAGES`：`zh-*` → 中国語、`ja-*` → 日本語、それ以外 → English）
- 環境変数 `OPENCODE_QUOTA_LANG=zh`、`OPENCODE_QUOTA_LANG=en`、`OPENCODE_QUOTA_LANG=ja` で強制指定できます
- OpenCode のプラグインオプションでも指定できます：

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

## 設定ファイル

設定ファイルの場所（優先順）：

1. 環境変数 `OPENCODE_QUOTA_CONFIG` で指定したファイル
2. `~/.config/opencode/quota.jsonc`
3. `~/.config/opencode/quota.json`

JSONC（コメント、末尾カンマ）に対応。**設定ファイルがない場合、プロバイダーは自動追加されず、既存のキーも読み込みません**。パネルに `/quota add` の案内が表示され、追加すると `quota.json` に書き込まれます。

### 複数プロバイダー形式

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

旧形式の単一プロバイダー設定（トップレベルに `preset` / `title` / `url` / `fields` など）も完全互換で、単一プロバイダーとして扱われます。`sources: []` はプロバイダー未設定を意味します。

### カスタムプロバイダーのフィールド

```jsonc
{
  "title": "My Relay",
  "url": "https://example.com/api/usage",
  "method": "GET",
  "headers": { "X-Custom": "value" },
  "auth": {
    "type": "bearer", // bearer | header | query | none
    "name": "Authorization", // header/query 名、任意
    "value": "Bearer {key}", // 任意のテンプレート。{key} は実際のキーに置換
    "key": "{env:MYPROVIDER_API_KEY}", // 直接 Key を書くか、{env:変数名} を記述
  },
  "fields": {
    "plan": "data.plan",
    "used5h": "data.used_5h_pct", // 使用済み％ 0-100
    "used7d": { "used": "data.cost_7d", "limit": "data.limit_7d" },
    "usedMonth": { "remaining": "data.left", "total": "data.total" },
    "resets5h": "data.resets_5h_at",
    "resets7d": "data.resets_7d_at",
    "periodEnd": "data.period_end",
    "balance": "data.balance",
  },
  "balanceScale": 1, // 表示額 = 元の値 / balanceScale；マイクロ単位は 1000000
  "currency": "$", // 金額プレフィックス
}
```

フィールドマッピング：

- **パス**：ドット区切り、配列インデックス対応（例 `balance_infos[0].total_balance`）。
- **パーセントフィールド**（`used5h` / `used7d` / `usedMonth`）は単一ルールまたは順番に試す配列を指定可能：
  - `"path"`：値自体が使用済み％（0-100、`"8%"` のような文字列も可）
  - `{ "path": "data.ratio", "scale": 100 }`：値を読み `scale` を掛ける
  - `{ "used": "path", "limit": "path" }`：`used / limit * 100`
  - `{ "remaining": "path", "total": "path" }`：`(1 - remaining / total) * 100`
  - `{ "find": "data.limits", "where": { "type": ["CREDIT_LIMIT", "TOKENS_LIMIT"], "unit": 3 }, "value": "percentage", "scale": 1 }`：配列から条件に合う最初の要素を選択（`where` の値は単一値または配列）
- **テキストフィールド**（`plan` / リセット時刻）：パス、`find` ルール、または最初に値があるものを選ぶ配列。時刻は ISO 文字列、秒、ミリ秒タイムスタンプに対応。
- **残高**：パス、`find` ルール、または `{ "subtract": "data.total_credits", "minus": "data.total_usage" }` で差額を計算。
- **値がないフィールドは非表示**：5h / 週上限のないプランや残高のみの従量課金アカウントで空の行は出ません。
- **リクエストヘッダー**は `{key}` と `{env:変数名}` に対応。不足ヘッダーは `/quota add` 時に入力ダイアログが出ます。
- **キー取得元**：プラグイン設定 / 環境変数を優先し、次に OpenCode の `opencode.json(c)` と `auth.json` から対応または同一ホストの provider Key を読み込みます。
- `quota.json` を編集すると次の自動 / 手動更新で反映されます（再起動不要）。

## カスタムプロバイダーモジュールと SDK

各内蔵プロバイダーは `src/providers/` 配下の独立モジュールで、`defineProvider` を通じて `ProviderRegistry` に登録されます。個別に登録・アンロード・再読み込みできます。カスタムモジュールは `quota.json` の `modules` に指定できます：

```jsonc
{
  "modules": ["./my-providers/demo.ts"],
  "sources": [{ "preset": "demo" }],
}
```

`modules` から削除すると次回更新時にアンロードされます。詳細は [docs/providers.md](./docs/providers.md)、`opencode-quota/provider-sdk` から `defineProvider` とフィールド解析ヘルパーをインポートできます。

## プランの違いと従量課金アカウント

- パネルは **API が実際に返した値がある行のみ表示** します。`null`、空値、欠落フィールドは自動非表示になり、空のプレースホルダーバーは出ません。
- **5h または週上限のないプラン**：preset のままでも、`fields.used5h` / `fields.used7d` を削除しても同じです。
- **従量課金 / 残高購入アカウント**：`balance` だけ設定すれば残高のみ表示。`examples/balance-only.json` 参照。内蔵の `deepseek`、`moonshot`、`stepfun`、`novita`、`ppio` などはもともと残高のみです。
- マッピングした全フィールドが値を取れない場合、パネルには「暂无可显示的额度数据」と表示されます（通常はフィールドマッピングと API 応答の不一致）。
- 複数プロバイダーを設定した場合、それぞれ別ブロックで表示され、1 つが失敗しても他に影響しません。

## 他のサイドバープラグインとの共存

- パネルは `sidebar.content` の `before` に配置され、右サイドバー内容の最上部に固定されます。他プラグインが大量にコンテンツを追加しても、スクロール領域の下に押し出されて見えなくなることはありません。
- パネルは `flexShrink: 0` を設定し、通常のブロックとして自身の高さで表示されます。他プラグインと重なったり圧縮されたりしません。
- 他プラグインが `sidebar.content` を `replace` で引き継いでも、`before` は描画されるためこのパネルは上書きされません。
- パネルは他プラグインの内容を置換 / 変更しません。他の追加項目もそのまま表示され、サイドバーは通常どおりスクロールできます。

## ファイル構成

```
opencode-quota/
├── package.json
├── index.ts / tui.tsx   # 薄い server / TUI エントリ
├── src/
│   ├── core/            # 設定、フィールド、認証、OpenCode コンテキスト、HTTP、i18n、レジストリ
│   ├── providers/       # プロバイダーごとの独立モジュール + index.ts
│   ├── tui/             # コントローラー、コンポーネント、プラグイン入口
│   ├── provider-sdk.ts  # プロバイダー拡張 API
│   └── server.ts
├── docs/providers.md    # プロバイダー API ドキュメント
├── tests/               # vitest ユニット/統合テストとベンチマーク
├── examples/            # 設定例
├── README*.md
└── LICENSE
```

## 開発

```bash
bun install
bun run check   # tsc --noEmit + eslint . + vitest run
bun run bench   # vitest bench
bun run format  # prettier --write .
```

## アンインストール

`~/.config/opencode/plugins/quota` を削除（必要なら `~/.config/opencode/quota.json` も削除）します。`opencode plugin add` で入れた場合は `opencode plugin remove opencode-quota` を実行します。

## セキュリティ

本物の API Key を公開リポジトリにコミットしないでください。`quota.json` に平文 Key を書いた場合はそのファイルを共有しないでください。自分で設定する `{env:変数名}` の利用を推奨します。

## License

[MIT](./LICENSE)
