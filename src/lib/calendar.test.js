import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  countDays,
  endOfMonth,
  endOfWeek,
  getSaudiToday,
  monthGrid,
  weekdayOf,
} from './calendar.js'

describe('days', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-05', 7)).toBe('2026-12-12')
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('knows the weekday (0 is Sunday)', () => {
    expect(weekdayOf('2026-12-05')).toBe(6) // a Saturday
    expect(weekdayOf('2026-12-06')).toBe(0) // a Sunday
  })

  it('ends the week on Saturday', () => {
    expect(endOfWeek('2026-12-06')).toBe('2026-12-12') // Sunday to the next Saturday
    expect(endOfWeek('2026-12-09')).toBe('2026-12-12')
    expect(endOfWeek('2026-12-12')).toBe('2026-12-12') // a Saturday is its own week's end
  })

  it('ends the month on its last day, leap years too', () => {
    expect(endOfMonth('2026-12-05')).toBe('2026-12-31')
    expect(endOfMonth('2026-11-30')).toBe('2026-11-30')
    expect(endOfMonth('2028-02-10')).toBe('2028-02-29')
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28')
  })

  it('moves to the first day of another month', () => {
    expect(addMonths('2026-12-05', 0)).toBe('2026-12-01')
    expect(addMonths('2026-12-05', 1)).toBe('2027-01-01')
    expect(addMonths('2026-01-31', -1)).toBe('2025-12-01')
  })

  it('counts both ends of a range', () => {
    expect(countDays('2026-12-05', '2026-12-05')).toBe(1)
    expect(countDays('2026-12-05', '2026-12-12')).toBe(8)
    expect(countDays('2026-12-30', '2027-01-02')).toBe(4)
  })
})

describe('monthGrid', () => {
  it('lays a month in weeks of 7 starting on Sunday', () => {
    // December 2026 starts on a Tuesday.
    const weeks = monthGrid('2026-12-15')
    expect(weeks.every((week) => week.length === 7)).toBe(true)
    expect(weeks[0]).toEqual([
      null,
      null,
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ])
    expect(weeks.flat().filter(Boolean)).toHaveLength(31)
    expect(weeks.at(-1).filter(Boolean).at(-1)).toBe('2026-12-31')
  })

  it('needs no empty cell before a month that starts on Sunday', () => {
    const weeks = monthGrid('2026-11-10') // November 2026 starts on a Sunday
    expect(weeks[0][0]).toBe('2026-11-01')
  })
})

describe('getSaudiToday', () => {
  it('gives the Saudi date, not the computer’s', () => {
    // 22:00 UTC is 01:00 the next day in Riyadh (UTC+3).
    expect(getSaudiToday(new Date('2026-12-05T22:00:00Z'))).toBe('2026-12-06')
    expect(getSaudiToday(new Date('2026-12-05T20:59:00Z'))).toBe('2026-12-05')
    // 20:59 in Los Angeles (UTC-8) is still the 5th there, but already 07:59 on the 6th in Riyadh.
    expect(getSaudiToday(new Date('2026-12-06T04:59:00Z'))).toBe('2026-12-06')
  })
})
