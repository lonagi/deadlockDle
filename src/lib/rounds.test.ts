import { describe, expect, it } from 'vitest'
import { answerId, pools, puzzleSeed, variant } from './schedule'
import type { ModeId } from './pools'

const MODES: ModeId[] = ['classic', 'quote', 'ability', 'splash', 'emoji', 'voice', 'item']

describe('unlimited rounds per day', () => {
  it('round 0 is the scheduled daily puzzle and extra rounds never repeat it', () => {
    for (const mode of MODES) {
      for (const day of [0, 1, 37]) {
        const daily = answerId(mode, day)
        expect(answerId(mode, day, 0)).toBe(daily)
        const tomorrow = answerId(mode, day + 1)
        for (let r = 1; r <= 60; r++) {
          expect(answerId(mode, day, r)).not.toBe(daily)
          expect(answerId(mode, day, r)).not.toBe(tomorrow)
        }
      }
    }
  })

  it('extra rounds walk through the whole pool before repeating, the same for everyone', () => {
    for (const mode of MODES) {
      const pool = pools[mode]
      const skip = new Set([answerId(mode, 3), answerId(mode, 4)])
      const seen = new Set<number>()
      for (let r = 1; r < pool.length; r++) seen.add(answerId(mode, 3, r))
      expect(seen.size).toBe(pool.filter((id) => !skip.has(id)).length)
      expect(answerId(mode, 3, 7)).toBe(answerId(mode, 3, 7))
    }
  })

  it('different days give different extra sequences', () => {
    const a = Array.from({ length: 10 }, (_, r) => answerId('classic', 5, r + 1))
    const b = Array.from({ length: 10 }, (_, r) => answerId('classic', 6, r + 1))
    expect(a).not.toEqual(b)
  })

  it('the daily puzzle keeps its old variant seed', () => {
    expect(puzzleSeed(4, 0)).toBe(4)
    expect(variant('quote', puzzleSeed(4, 0), 'line', 25)).toBe(variant('quote', 4, 'line', 25))
    expect(puzzleSeed(4, 2)).toBe('4.2')
  })
})
