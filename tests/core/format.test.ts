import { describe, expect, it } from "vitest"
import {
  formatAmount,
  formatBar,
  formatCountdown,
  formatPercent,
  parseTime,
  quotaColor,
  remainingPercent,
  usageSummaryBody,
} from "../../src/core/format.ts"
import { setLanguage } from "../../src/core/i18n.ts"

const colors = { text: "white", muted: "gray", success: "green", warning: "yellow", error: "red" }

describe("format", () => {
  it("formats remaining percentages and bars", () => {
    expect(remainingPercent(150)).toBe(0)
    expect(remainingPercent(undefined)).toBeUndefined()
    expect(formatPercent(40)).toBe("60.0%")
    expect(formatPercent(0)).toBe("100%")
    expect(formatPercent(undefined)).toBe("--")
    expect(formatBar(undefined)).toBe("░".repeat(10))
    expect(formatBar(40)).toBe("██████░░░░")
  })

  it("colors quotas by remaining thresholds", () => {
    expect(quotaColor(95, colors)).toBe("red")
    expect(quotaColor(80, colors)).toBe("yellow")
    expect(quotaColor(10, colors)).toBe("green")
    expect(quotaColor(undefined, colors)).toBe("gray")
  })

  it("parses ISO, second and millisecond timestamps and formats countdowns", () => {
    const now = Date.UTC(2026, 0, 1, 0, 0, 0)
    expect(parseTime("2026-01-01T01:00:00.000Z")).toBe(now + 3600_000)
    expect(parseTime(String(Math.floor((now + 3600_000) / 1000)))).toBe(now + 3600_000)
    expect(parseTime(String(now + 3600_000))).toBe(now + 3600_000)
    expect(parseTime("bad")).toBeUndefined()
    expect(formatCountdown("2026-01-01T01:00:00.000Z", now)).toBe("1h")
    expect(formatCountdown(new Date(now - 1000).toISOString(), now)).toBe("now")
    expect(formatCountdown(undefined, now)).toBe("--")
  })

  it("formats amounts and summary bodies", () => {
    expect(formatAmount(undefined, "$")).toBe("--")
    expect(formatAmount(7.5, "$")).toBe("$7.50")
    setLanguage("en")
    expect(usageSummaryBody({ plan: "Pro", used5h: 40, used7d: 20, usedMonth: 10, balance: 7.5 }, "$")).toBe(
      "Pro · 5h 60.0% · Week 80.0% · Month 90.0% · Balance $7.50",
    )
    expect(usageSummaryBody({}, "$")).toBe("No quota data available")
    setLanguage("zh")
  })
})
