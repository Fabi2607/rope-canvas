import { describe, expect, it } from 'vitest'
import { CARABINERS, FRAMES, carabiner } from './carabiners'

describe.each(Object.entries(FRAMES))('frame %s', (_, frame) => {
  const c = carabiner(frame)
  it('has its ports on the load axis, its real length apart, and the gate on the right', () => {
    const [top, bottom] = c.ports
    expect([top.x, bottom.x]).toEqual([0, 0])
    expect(top.y).toBeCloseTo(-bottom.y)
    expect(bottom.y - top.y + c.thick - 1).toBeCloseTo((frame.length * 54) / 113, 0)
    expect(Math.min(c.nose[0], c.hinge[0])).toBeGreaterThan(c.thick)
  })
  it('hangs with the nose down unless told otherwise', () => {
    expect(c.nose[1]).toBeGreaterThan(c.hinge[1])
    const up = carabiner(frame, { noseUp: true })
    expect(up.nose[1]).toBeLessThan(up.hinge[1])
  })
})
it('gives all generic carabiners the same reach', () => {
  for (const c of Object.values(CARABINERS)) expect(c.ports.slice(0, 2).map((p) => p.y)).toEqual([-23.5, 23.5])
})
