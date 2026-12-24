import type { DeviceWay, Way } from './reeve'

/*
 * A bobbin with the brake strand tied off for letting go with both hands: the whole way of the rope, from the strand to
 * the anchor to the end that hangs free. On its way up, the brake strand passes in front of the cam, if there is one, and
 * of the load strand, and goes in between the load strand and the device: over the one, and under the edge of the front
 * plate, where it turns behind the device.
 */

/** Under the lower wheel and over the upper one, from their centres and the radius of the rope on them. */
const wheels = (x: number, upper: number, lower: number, r: number): Way => {
  const half = (upper + lower) / 2
  return [[x - r - 0.5, upper - 13], [x - r - 1, upper + 2], [x - r, lower - 1], [x - r * 0.7, lower + r * 0.75], [x, lower + r], [x + r * 0.7, lower + r * 0.7], [x + r, lower - 1],
    [x + r * 0.55, half + 1.5], [x, half], [x - r * 0.55, half - 1.5], [x - r, upper + 1], [x - r * 0.7, upper - r * 0.7], [x, upper - r], [x + r * 0.7, upper - r * 0.75], [x + r + 0.5, upper - 1]]
}
/** A bight of the brake strand through the carabiner, up behind the device, and over its top to the front again. For an eye at y 34. */
const BIGHT: Way = [[13.5, -10], [15.5, 8], [13, 28, 'front'], [7, 41, 'front'], [0, 45.5, 'clip'], [-8, 46, 'clip'], [-13.5, 41], [-14, 24, 'front'], [-14, 8, 'front'], [-12.5, -4, 'over'], [-3, -12, 'behind'], [5, -14.5, 'behind'], [12, -13, 'behind'],
  [18.5, -7, 'front'], [15, 6, 'front'], [0, 19, 'front'], [-13, 30, 'front'], [-20.5, 42, 'front'], [-18, 53, 'clip'], [-8, 57.5, 'clip'], [1, 58, 'front'], [15, 63.5]]
/** Across the front, round the spur of the braking carabiner and up behind the device, twice. */
const SPUR: Way = [[14, -12, 'front'], [12.5, -1, 'front'], [2, 13, 'front'], [-13, 26, 'front'], [-23.5, 38, 'front'], [-23.5, 46, 'clip'], [-18, 50.5, 'clip'], [-12.5, 48.5, 'front'], [-12, 40, 'front'], [-13.5, 28, 'front'], [-12.5, 16.5, 'front'], [-12.5, 4, 'front'], [-10.5, -3, 'over'], [-3, -9, 'behind'], [3, -10, 'behind'], [11, -8, 'behind'],
  [17.5, -1, 'front'], [14, 10, 'front'], [0, 23, 'front'], [-17, 34, 'front'], [-27, 46, 'front'], [-25.5, 55, 'clip'], [-18, 59.5, 'clip'], [-11.5, 57, 'front'], [-9.5, 48, 'front'], [-10, 32, 'front'], [-14.5, 16.5, 'front'], [-16, 3, 'front'], [-13.5, -9, 'over'], [-3, -17, 'behind'], [3, -19, 'behind'], [10, -19, 'behind'],
  [20, -14], [25, 4], [26.5, 26]]

/** The way of the rope through a tied-off bobbin with these pulleys, and with its eye `down` from where the lines above have it. */
export function bobbinTiedOff(x: number, upper: number, lower: number, r: number, down = 0): DeviceWay {
  const run = wheels(x, upper, lower, r), moved = (way: Way) => way.map(([a, b, ...layer]): Way[number] => [a, b + down, ...layer])
  return { ports: ['upper', 'lower'], line: [...run, ...moved(BIGHT)], spur: [...run, ...moved(SPUR)] }
}
