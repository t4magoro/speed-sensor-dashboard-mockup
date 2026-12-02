import { day, status, type Detection } from "@/domain/model"
import type { WorkspaceSearch } from "@/app/workspace/search"

const hourFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta", hour: "2-digit", hourCycle: "h23",
})

export const speedStates = {
  safe: "Aman", near: "Mendekati batas", over: "Melebihi batas", extreme: "Berlebihan",
} as const

type StateKey = keyof typeof speedStates
type Hour = { label: string; total: number } & Record<StateKey, number>
const stateKeys = Object.keys(speedStates) as StateKey[]

export function hourOf(time: string) {
  return hourFormatter.format(new Date(time))
}

export function hourRange(label: string) {
  const next = String((Number(label) + 1) % 24).padStart(2, "0")
  return `${label}.00–${next}.00`
}

export function hourlyActivity(records: Array<Pick<Detection, "time" | "speed" | "limit" | "tolerance">>) {
  const hours: Hour[] = Array.from({ length: 24 }, (_, hour) => ({
    label: String(hour).padStart(2, "0"), total: 0, safe: 0, near: 0, over: 0, extreme: 0,
  }))
  for (const record of records) {
    const group = hours[Number(hourOf(record.time))]
    const label = status(record).label
    const category = stateKeys.find(key => speedStates[key] === label) ?? "safe"
    group.total += 1
    group[category] += 1
  }
  return hours
}

export function selectHours(hours: Hour[], selectedHour?: string) {
  const first = hours.findIndex(hour => hour.total > 0)
  if (first < 0) return { visible: [], peak: undefined, selected: undefined }
  const last = hours.findLastIndex(hour => hour.total > 0)
  const peak = hours.reduce((best, hour) => hour.total > best.total ? hour : best)
  const explicit = hours.findIndex(hour => hour.label === selectedHour)
  const from = Math.max(0, first - 1)
  const through = Math.min(hours.length - 1, last + 1)
  return {
    visible: hours.slice(explicit < 0 ? from : Math.min(from, explicit), Math.max(through, explicit) + 1),
    peak,
    selected: hours[explicit] ?? peak,
  }
}

export function matchesRecord(record: Detection, filters: WorkspaceSearch) {
  if (filters.point && record.point !== filters.point) return false
  if (filters.from || filters.to) {
    const calendarDate = day(record.time)
    if (filters.from && calendarDate < filters.from) return false
    if (filters.to && calendarDate > filters.to) return false
  }
  if (filters.min != null && filters.min !== "" && record.speed < Number(filters.min)) return false
  if (filters.max != null && filters.max !== "" && record.speed > Number(filters.max)) return false
  if (filters.direction && record.direction !== filters.direction) return false
  return !filters.state || status(record).label === filters.state
}

export function filterRecords(records: Detection[], filters: WorkspaceSearch) {
  return records.filter(record => matchesRecord(record, filters))
}
