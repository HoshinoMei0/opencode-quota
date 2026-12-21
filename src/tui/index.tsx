import { Plugin } from "@opencode/plugin/tui"
import { createSignal } from "solid-js"
import { detectLanguage, setLanguage, t } from "../core/i18n"
import type { Snapshot } from "../core/types"
import { createBuiltinRegistry } from "../providers"
import { QuotaPanel } from "./components"
import { QuotaController } from "./controller"

const REFRESH_INTERVAL_MS = 60_000

export default Plugin.define({
  id: "quota.panel",
  setup(context: any) {
    setLanguage(detectLanguage(context?.options))
    const [snapshot, setSnapshot] = createSignal<Snapshot>({ sources: [], loaded: false, updatedAt: null })
    const registry = createBuiltinRegistry()
    const controller = new QuotaController({
      registry,
      onSnapshot: setSnapshot,
      ui: {
        toast: (input) => context.ui.toast.show(input),
        prompt: (input) => context.ui.dialog.prompt(input),
        select: (input) => context.ui.dialog.select(input),
        alert: (input) => context.ui.dialog.alert(input),
      },
    })

    const runSafely = (handler: (input?: string) => Promise<void>) => (input?: string) => {
      void handler(input).catch((error) => {
        context.ui.toast.show({
          title: t("operationFailed"),
          message: error instanceof Error ? error.message : String(error),
        })
      })
    }

    const disposeSidebar = context.ui.slot({
      before: "sidebar.content",
      render: () => <QuotaPanel snapshot={snapshot()} theme={context.theme} />,
    })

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
          run: runSafely((input?: string) => controller.runCommand(input)),
        },
        {
          id: "quota.add",
          title: t("cmdAddTitle"),
          group: t("cmdGroup"),
          palette: true,
          suggested: true,
          slash: { name: "quota-add", arguments: true },
          run: runSafely((input?: string) =>
            controller.runCommand(typeof input === "string" && input.trim() ? `add ${input.trim()}` : "add"),
          ),
        },
        {
          id: "quota.remove",
          title: t("cmdRemoveTitle"),
          group: t("cmdGroup"),
          palette: true,
          suggested: true,
          slash: { name: "quota-remove", arguments: true },
          run: runSafely((input?: string) =>
            controller.runCommand(typeof input === "string" && input.trim() ? `remove ${input.trim()}` : "remove"),
          ),
        },
        {
          id: "quota.list",
          title: t("cmdListTitle"),
          group: t("cmdGroup"),
          palette: true,
          suggested: true,
          slash: { name: "quota-list" },
          run: runSafely(() => controller.runCommand("list")),
        },
        {
          id: "quota.refresh",
          title: t("cmdRefreshTitle"),
          group: t("cmdGroup"),
          palette: true,
          suggested: true,
          slash: { name: "quota-refresh" },
          run: runSafely(() => controller.refresh(true)),
        },
        {
          id: "quota.help",
          title: t("cmdHelpTitle"),
          group: t("cmdGroup"),
          palette: true,
          suggested: true,
          slash: { name: "quota-help" },
          run: runSafely(() => controller.runCommand("help")),
        },
      ],
    }))

    void controller.refresh(false)
    const timer = setInterval(() => {
      void controller.refresh(false)
    }, REFRESH_INTERVAL_MS)

    return () => {
      clearInterval(timer)
      controller.dispose()
      disposeSidebar()
    }
  },
})
