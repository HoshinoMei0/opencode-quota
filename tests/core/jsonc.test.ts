import { describe, expect, it } from "vitest"
import { parseJsonc, stripJsonComments, stripTrailingCommas } from "../../src/core/jsonc.ts"

describe("jsonc", () => {
  it("strips line/block comments but keeps strings", () => {
    const input = `{
      // comment
      "url": "https://example.com/a//b",
      /* block */
      "text": "/* not comment */",
    }`
    expect(parseJsonc(input)).toEqual({
      url: "https://example.com/a//b",
      text: "/* not comment */",
    })
  })

  it("removes trailing commas only outside strings", () => {
    const input = `{"a": "x,y,", "b": [1, 2,],}`
    expect(stripTrailingCommas(input)).toBe(`{"a": "x,y,", "b": [1, 2]}`)
    expect(stripJsonComments(input)).toBe(`{"a": "x,y,", "b": [1, 2]}`)
  })

  it("handles BOM and escaped quotes", () => {
    expect(parseJsonc('\uFEFF{"a":"\\"//\\"" // c\n}')).toEqual({ a: '"//"' })
  })
})
