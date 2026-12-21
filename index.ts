import { Plugin } from "@opencode/plugin"

// 这个插件的主要功能都在 TUI 部分（./tui）。这里保留一个空的 server part，
// 让包能被 opencode plugin add / opencode.json 的 plugins 正常加载。
export default Plugin.define({
  id: "quota.panel",
  setup() {},
})
