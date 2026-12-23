import { describe, expect, it } from 'vitest'
import { fromLabel, pullAt, stretchAt, toLabel } from './stretch'

describe('how rope stretches', () => {
  it('goes through its value at 1 kN and flattens', () => {
    expect(stretchAt(3, 0)).toBe(0)
    expect(stretchAt(3, 1)).toBeCloseTo(3, 10)
    expect(stretchAt(3, 4)).toBeLessThan(4 * 3 * 0.8)
    for (let f = 0; f < 40; f += 0.5) expect(stretchAt(3, f + 0.5)).toBeGreaterThan(stretchAt(3, f))
  })

  it('finds the force of a stretch, also beyond what was measured', () => {
    for (const one of [0.3, 3.5, 11]) for (const f of [1e-4, 0.01, 0.5, 1, 6, 19.9, 20, 20.1, 60]) expect(pullAt(one, stretchAt(one, f)).force).toBeCloseTo(f, 6)
    expect(pullAt(3, -1)).toEqual({ force: 0, work: 0 })
  })

  it('has a work whose slope is the force', () => {
    for (const s of [1e-4, 0.0299, 0.0301, 0.5, 4, 19, 22, 30]) {
      const d = s * 1e-4
      expect((pullAt(3, s + d).work - pullAt(3, s - d).work) / (2 * d) / pullAt(3, s).force).toBeCloseTo(1, 4)
    }
  })

  it('reads labels: 50 to 150 kg for semi-static rope, 5 to 80 kg for dynamic rope', () => {
    const kg = 0.00981
    expect(stretchAt(fromLabel(3), 150 * kg) - stretchAt(fromLabel(3), 50 * kg)).toBeCloseTo(3, 10)
    expect(stretchAt(fromLabel(8, true), 80 * kg) - stretchAt(fromLabel(8, true), 5 * kg)).toBeCloseTo(8, 10)
    expect(fromLabel(3.5)).toBeCloseTo(3.97, 2)
    expect(toLabel(fromLabel(2.4))).toBeCloseTo(2.4, 10)
  })
})
