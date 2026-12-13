import { describe, expect, it } from 'vitest'
import {
  getTrackingSteps,
  isTrackingFinal,
  isTrackingToken,
} from './orderTracking.js'
import { matchRoute, parseHash, trackHash } from './routes.js'

const TOKEN = 'a1'.repeat(32)

describe('trackHash', () => {
  it('carries the number in the path and the token in the query', () => {
    const hash = trackHash('MH-1024', TOKEN)
    expect(hash).toBe(`#/track/MH-1024?k=${TOKEN}`)
    const { path, query } = parseHash(hash)
    expect(matchRoute(path)).toEqual({
      name: 'track',
      params: { number: 'MH-1024' },
    })
    expect(query.k).toBe(TOKEN)
  })
})

describe('isTrackingToken', () => {
  it('is 64 hex digits', () => {
    expect(isTrackingToken(TOKEN)).toBe(true)
    expect(isTrackingToken(TOKEN.slice(1))).toBe(false)
    expect(isTrackingToken(TOKEN.toUpperCase())).toBe(false)
    expect(isTrackingToken(undefined)).toBe(false)
  })
})

describe('getTrackingSteps', () => {
  const states = (result) => result.steps.map((step) => step.state)

  it('shows how far a delivery is', () => {
    const result = getTrackingSteps('delivery', 'out_for_delivery', [
      { status: 'new', at: 't1' },
      { status: 'preparing', at: 't2' },
      { status: 'out_for_delivery', at: 't3' },
    ])
    expect(result.steps.map((step) => step.status)).toEqual([
      'new',
      'preparing',
      'out_for_delivery',
      'delivered',
    ])
    expect(states(result)).toEqual(['done', 'done', 'current', 'todo'])
    expect(result.steps.map((step) => step.at)).toEqual([
      't1',
      't2',
      't3',
      null,
    ])
    expect(result.notice).toBeNull()
  })

  it('has "ready for pickup" for a pickup, and every step done at the end', () => {
    const result = getTrackingSteps('pickup', 'picked_up')
    expect(result.steps[2].status).toBe('ready_for_pickup')
    expect(states(result)).toEqual(['done', 'done', 'done', 'done'])
  })

  it('takes the last time a step was reached (a delivery sent out again)', () => {
    const result = getTrackingSteps('delivery', 'out_for_delivery', [
      { status: 'out_for_delivery', at: 'first' },
      { status: 'preparing', at: 'again' },
      { status: 'out_for_delivery', at: 'second' },
    ])
    expect(result.steps[2].at).toBe('second')
  })

  it('says when a delivery could not be made, and when the order was cancelled', () => {
    expect(getTrackingSteps('delivery', 'delivery_failed').notice).toBe(
      'delivery_failed',
    )
    expect(getTrackingSteps('delivery', 'cancelled')).toEqual({
      steps: [],
      notice: 'cancelled',
    })
  })
})

describe('isTrackingFinal', () => {
  it('stops at the end', () => {
    expect(isTrackingFinal('delivered')).toBe(true)
    expect(isTrackingFinal('cancelled')).toBe(true)
    expect(isTrackingFinal('delivery_failed')).toBe(false)
  })
})
