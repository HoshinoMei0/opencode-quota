import type { ProviderDefinition } from "../core/types"
import ai302 from "./ai302.ts"
import api2d from "./api2d.ts"
import deepseek from "./deepseek.ts"
import glm_intl from "./glm-intl.ts"
import glm from "./glm.ts"
import kimi_code_intl from "./kimi-code-intl.ts"
import kimi_code from "./kimi-code.ts"
import minimax_intl from "./minimax-intl.ts"
import minimax from "./minimax.ts"
import moonshot_intl from "./moonshot-intl.ts"
import moonshot from "./moonshot.ts"
import novita from "./novita.ts"
import opencode_go from "./opencode-go.ts"
import opencode_zen from "./opencode-zen.ts"
import openkodo from "./openkodo.ts"
import openrouter_credits from "./openrouter-credits.ts"
import openrouter from "./openrouter.ts"
import ppio from "./ppio.ts"
import siliconflow_intl from "./siliconflow-intl.ts"
import siliconflow from "./siliconflow.ts"
import stepfun_intl from "./stepfun-intl.ts"
import stepfun from "./stepfun.ts"
import { ProviderRegistry } from "../core/registry"

export const BUILTIN_PROVIDERS: ProviderDefinition[] = [
  ai302,
  api2d,
  deepseek,
  glm_intl,
  glm,
  kimi_code_intl,
  kimi_code,
  minimax_intl,
  minimax,
  moonshot_intl,
  moonshot,
  novita,
  opencode_go,
  opencode_zen,
  openkodo,
  openrouter_credits,
  openrouter,
  ppio,
  siliconflow_intl,
  siliconflow,
  stepfun_intl,
  stepfun,
]

export function createBuiltinRegistry(): ProviderRegistry {
  const registry = new ProviderRegistry()
  for (const provider of BUILTIN_PROVIDERS) registry.register(provider)
  return registry
}
