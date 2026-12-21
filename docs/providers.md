# Provider API

Providers live in `src/providers/` and are plain modules exporting `defineProvider(...)`.

```ts
import { defineProvider } from "../core/provider"

export default defineProvider({
  id: "demo",
  title: "Demo",
  category: "balance", // "balance" | "quota"
  aliases: ["demo-alt"],
  endpoint: "https://api.demo.example/usage",
  auth: { type: "bearer", env: ["DEMO_API_KEY"] },
  fields: {
    plan: "data.plan",
    used5h: "data.used_5h_pct",
    used7d: { used: "data.used", limit: "data.limit" },
    balance: "data.balance",
  },
  balanceScale: 1,
  currency: "$",
})
```

## Lifecycle

- `src/providers/index.ts` registers built-in providers into `ProviderRegistry`.
- Register or remove providers at runtime with `registry.register(provider)`, `registry.unregister(id)`, `registry.loadModule(file)`, `registry.reloadModule(file)`, and `registry.unloadModule(file)`.
- `quota.json` can list external provider modules; relative paths resolve from the config file directory:

```jsonc
{
  "modules": ["./my-providers/demo.ts"],
  "sources": [{ "preset": "demo" }],
}
```

External modules default-export one provider or an array of providers. Removing a module from `modules` unloads its providers on the next refresh.

## Auth and keys

`auth` supports `bearer`, `header`, `query`, and `none`. Key lookup order:

1. `source.auth.key` (literal or explicit `{env:NAME}`)
2. `auth.env` names and `<PROVIDER_ID>_API_KEY`
3. OpenCode config `providers.<id>.options/settings.apiKey`
4. OpenCode `auth.json` entry for the id
5. OpenCode provider with the same endpoint host

Use `auth.opencodeProviders` to add extra OpenCode provider ids to check.

## Hooks

- `parse(data, context)` receives field helpers and returns a partial `Usage` merged over field-based parsing.
- `buildRequest(context)` returns `{ url, method, headers }` for custom request logic.

The same exports are available from `opencode-quota/provider-sdk`.
