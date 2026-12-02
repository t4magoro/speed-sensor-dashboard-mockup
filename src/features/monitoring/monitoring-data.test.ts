import { describe, expect, it } from "vitest"
import type { Detection } from "@/domain/model"
import { filterRecords, hourRange, hourlyActivity, selectHours } from "./monitoring-data"

function detection(id: string, time: string, speed: number): Detection {
  return { id, time, point: "P01", speed, limit: 20, tolerance: 5, direction: "Menuju", lane: 1, distance: 20, track: null, flags: [] }
}

describe("operational time filters", () => {
  const previousDay = detection("before", "2026-12-01T16:59:59Z", 20)
  const midnight = detection("midnight", "2026-12-01T17:00:00Z", 23)

  it("shares inclusive WIB date boundaries between the log and hourly view", () => {
    expect(filterRecords([previousDay, midnight], { from: "2026-12-02", to: "2026-12-02" })).toEqual([midnight])
    const hours = hourlyActivity([previousDay, midnight])
    expect(hours[23]).toMatchObject({ label: "23", total: 1, safe: 1 })
    expect(hours[0]).toMatchObject({ label: "00", total: 1, near: 1 })
    expect(hourRange("23")).toBe("23.00–00.00")
  })

  it("keeps an explicitly linked hour selectable when it has no detections", () => {
    const hours = hourlyActivity([detection("morning", "2026-12-02T01:00:00Z", 19)])
    const plotted = selectHours(hours, "01")
    expect(plotted.peak?.label).toBe("08")
    expect(plotted.selected).toMatchObject({ label: "01", total: 0 })
    expect(plotted.visible[0].label).toBe("01")
  })
})
