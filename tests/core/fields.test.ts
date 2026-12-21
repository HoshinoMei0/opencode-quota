import { describe, expect, it } from "vitest"
import {
  finiteNumber,
  findItem,
  getPath,
  parseFields,
  percentFromParts,
  resolveAmount,
  resolvePercent,
  resolveText,
} from "../../src/core/fields.ts"

describe("fields", () => {
  it("reads dot and bracket paths", () => {
    const data = { data: { balance_infos: [{ total_balance: "110.00" }] } }
    expect(getPath(data, "data.balance_infos[0].total_balance")).toBe("110.00")
    expect(getPath(data, "missing.path")).toBeUndefined()
  })

  it("parses numbers and percent strings", () => {
    expect(finiteNumber("8%")).toBe(8)
    expect(finiteNumber(" 1.5 ")).toBe(1.5)
    expect(finiteNumber("n/a")).toBeUndefined()
    expect(percentFromParts(30, 120)).toBe(25)
    expect(percentFromParts(30, 0)).toBeUndefined()
  })

  it("finds array entries with scalar and array conditions", () => {
    const data = {
      data: {
        limits: [
          { type: "TIME_LIMIT", unit: 5, percentage: 5 },
          { type: "CREDIT_LIMIT", unit: 3, percentage: 35 },
          { type: "CREDIT_LIMIT", unit: 6, percentage: 61 },
        ],
      },
    }
    expect(
      findItem(data, { find: "data.limits", where: { type: "CREDIT_LIMIT", unit: 6 }, value: "percentage" })
        ?.percentage,
    ).toBe(61)
    expect(
      resolvePercent(data, {
        find: "data.limits",
        where: { type: ["CREDIT_LIMIT", "TOKENS_LIMIT"], unit: 3 },
        value: "percentage",
      }),
    ).toBe(35)
  })

  it("supports all percent spec forms in order", () => {
    const data = {
      pct: 40,
      ratio: 0.25,
      cost: 30,
      limit: 120,
      left: 3,
      total: 12,
      entries: [{ used: 2, cap: 8 }],
    }
    expect(resolvePercent(data, "pct")).toBe(40)
    expect(resolvePercent(data, { path: "ratio", scale: 100 })).toBe(25)
    expect(resolvePercent(data, { used: "cost", limit: "limit" })).toBe(25)
    expect(resolvePercent(data, { remaining: "left", total: "total" })).toBe(75)
    expect(resolvePercent(data, { find: "entries", where: {}, value: "used", scale: 10 })).toBe(20)
    expect(resolvePercent(data, ["missing", { used: "cost", limit: "limit" }])).toBe(25)
  })

  it("resolves text fallbacks and amounts", () => {
    const data = { a: null, b: 1756848000000, plan: "Pro", credits: 100, usage: 25 }
    expect(resolveText(data, ["a", "b"])).toBe("1756848000000")
    expect(resolveText(data, { find: "entries", where: {}, value: "x" })).toBeUndefined()
    expect(resolveAmount(data, "plan")).toBeUndefined()
    expect(resolveAmount(data, { subtract: "credits", minus: "usage" })).toBe(75)
    expect(resolveAmount(data, [{ subtract: "a", minus: "usage" }, "credits"])).toBe(100)
  })

  it("parses full openkodo-like usage fields", () => {
    const usage = parseFields(
      {
        plan: "Pro",
        window_5h_used_pct: 40,
        window_7d_used_pct: null,
        cost_7d_micros: 30,
        credits_per_week_micros: 120,
        plan_used_pct: 10,
        resets_5h_at: "2026-01-01T00:00:00Z",
        period_end: "2026-02-01T00:00:00Z",
        credits_remaining_micros: 7_500_000,
      },
      {
        plan: "plan",
        used5h: "window_5h_used_pct",
        used7d: ["window_7d_used_pct", { used: "cost_7d_micros", limit: "credits_per_week_micros" }],
        usedMonth: "plan_used_pct",
        resets5h: "resets_5h_at",
        periodEnd: "period_end",
        balance: "credits_remaining_micros",
      },
      1_000_000,
    )
    expect(usage).toMatchObject({
      plan: "Pro",
      used5h: 40,
      used7d: 25,
      usedMonth: 10,
      resets5h: "2026-01-01T00:00:00Z",
      periodEnd: "2026-02-01T00:00:00Z",
      balance: 7.5,
    })
  })
})
