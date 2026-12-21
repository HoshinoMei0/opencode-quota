import { describe, expect, it } from "vitest"
import { applyAuth, envNamesFor, resolveSecret, missingKeyMessage } from "../../src/core/auth.ts"
import { setLanguage } from "../../src/core/i18n.ts"

describe("auth", () => {
  it("resolves literal and env secrets", () => {
    expect(resolveSecret("sk-test", {})).toBe("sk-test")
    expect(resolveSecret("{env:MY_KEY}", { MY_KEY: "from-env" })).toBe("from-env")
    expect(resolveSecret("{env:MISSING}", {})).toBeUndefined()
    expect(resolveSecret("  ", {})).toBeUndefined()
  })

  it("builds bearer/header/query/none auth and renders templates", () => {
    const env = { ORG_ID: "wrk_1" }
    expect(
      applyAuth(
        "https://a.example/x",
        { "x-org-id": "{env:ORG_ID}", Empty: "{env:NOPE}" },
        { type: "bearer" },
        "k1",
        env,
      ),
    ).toEqual({
      url: "https://a.example/x",
      headers: { Accept: "application/json", "x-org-id": "wrk_1", Authorization: "Bearer k1" },
    })
    expect(
      applyAuth("https://a.example/x", {}, { type: "header", name: "Authorization", value: "{key}" }, "k1", env)
        .headers,
    ).toMatchObject({ Authorization: "k1" })
    const query = applyAuth("https://a.example/x?foo=bar", {}, { type: "query", name: "api_key" }, "k1", env)
    expect(query.url).toBe("https://a.example/x?foo=bar&api_key=k1")
    expect(applyAuth("https://a.example/x", {}, { type: "none" }, undefined, env).headers).toEqual({
      Accept: "application/json",
    })
  })

  it("throws on missing key/name and derives env names", () => {
    expect(() => applyAuth("https://a.example", {}, { type: "bearer" }, undefined)).toThrow()
    expect(() => applyAuth("https://a.example", {}, { type: "header" }, "k")).toThrow()
    expect(envNamesFor({ env: ["A_KEY"] }, "opencode-go")).toEqual(["A_KEY", "OPENCODE_GO_API_KEY"])
    setLanguage("zh")
    expect(missingKeyMessage({ title: "Test" })).toBe("未配置 Test API Key，使用 /quota add 填写")
  })
})
