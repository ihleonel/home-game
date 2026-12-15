import { describe, expect, it } from 'vitest'
import { BOARD_SIZE } from '../board'
import { CONSOLE_SIZE } from '../console'
import { GRID_SIZE } from '../grid'
import {
  BOARD_CENTER,
  MAX_FOV,
  MIN_FOV,
  QUARTER_TURN,
  dragTurnRadians,
  fovForAspect,
  SEAT_FOV,
  cameraFor,
  cellCenter,
  isoCamera,
  centrePrintRotation,
  nearestTurn,
  seatAzimuth,
  seatCorner,
  sectionCamera,
  turnToFace,
} from './camera'
import type { Point3, SeatCamera } from './camera'
import { BOARD_TOP, CONSOLE_PLACE } from './consolePlace'

/** The four corners of the printed board in world units, in circuit order. */
const CORNERS: readonly { seat: number; point: Point3 }[] = [
  { seat: 0, point: { x: 10.5, y: 0, z: 10.5 } },
  { seat: 1, point: { x: 0.5, y: 0, z: 10.5 } },
  { seat: 2, point: { x: 0.5, y: 0, z: 0.5 } },
  { seat: 3, point: { x: 10.5, y: 0, z: 0.5 } },
]

function distance(left: Point3, right: Point3): number {
  return Math.hypot(left.x - right.x, left.y - right.y, left.z - right.z)
}

function horizontalDistance(left: Point3, right: Point3): number {
  return Math.hypot(left.x - right.x, left.z - right.z)
}

describe('where each seat sits', () => {
  it('gives the four printed corners to the first four seats, in circuit order', () => {
    for (const { seat, point } of CORNERS) {
      expect([seat, seatCorner(seat)]).toEqual([seat, point])
    }
  })

  it('makes seats share a corner once there are more than four, the way people sit', () => {
    // Eight seats share four corners: two people on the same side of a real
    // table look from the same place.
    expect(seatCorner(4)).toEqual(seatCorner(0))
    expect(seatCorner(7)).toEqual(seatCorner(3))
    for (let seat = 0; seat < 8; seat += 1) {
      expect([seat, seatCorner(seat)]).toEqual([seat, seatCorner(seat % 4)])
    }
  })
})

describe('the camera of a seat', () => {
  it('aims between the middle of the board and the seat own corner', () => {
    // Not the centre: the near corner is where the readable cells are, so the aim
    // moves towards it and the far edge runs off the top, as in the reference.
    for (let seat = 0; seat < 8; seat += 1) {
      const { target } = cameraFor(seat)
      const corner = seatCorner(seat)
      const onTheLine =
        Math.abs(
          (target.x - BOARD_CENTER.x) * (corner.z - BOARD_CENTER.z) -
            (target.z - BOARD_CENTER.z) * (corner.x - BOARD_CENTER.x),
        ) < 1e-9
      const between = Math.hypot(target.x - BOARD_CENTER.x, target.z - BOARD_CENTER.z)
      expect([seat, onTheLine, between > 0, between < Math.hypot(corner.x - BOARD_CENTER.x, corner.z - BOARD_CENTER.z)]).toEqual(
        [seat, true, true, true],
      )
    }
  })

  it('stands outside the board, above the table', () => {
    for (let seat = 0; seat < 8; seat += 1) {
      const { position } = cameraFor(seat)
      // The board is eleven cells across (``GRID_SIZE``); forty is how many
      // spaces it holds, which is a different number and a trap worth naming.
      const outside =
        position.x < 0 || position.x > GRID_SIZE || position.z < 0 || position.z > GRID_SIZE
      expect([seat, outside, position.y > 0]).toEqual([seat, true, true])
    }
  })

  it('is low, which is what gives the reference image its foreshortening', () => {
    // Twenty-eight degrees: low enough that the near corner is close and the far
    // edge compressed, high enough that the corner stays inside a square frame.
    for (let seat = 0; seat < 8; seat += 1) {
      const { position } = cameraFor(seat)
      // Measured to the middle of the board: the aim sits closer to the corner,
      // and that is a framing decision, not the elevation of the camera.
      const elevation = (Math.atan2(position.y, horizontalDistance(position, BOARD_CENTER)) * 180) / Math.PI
      expect([seat, Math.round(elevation * 10) / 10]).toEqual([seat, 28])
    }
  })

  it("has the seat's own corner as the nearest one", () => {
    // The defining property of a seat's view: your corner is the one under your
    // nose, so what you must read first is the biggest thing on screen.
    for (let seat = 0; seat < 8; seat += 1) {
      const { position } = cameraFor(seat)
      const own = distance(position, seatCorner(seat))
      for (const { point } of CORNERS) {
        expect([seat, own <= distance(position, point)]).toEqual([seat, true])
      }
    }
  })

  it('never puts two different corners in the same place', () => {
    const places = CORNERS.map(({ seat }) => JSON.stringify(cameraFor(seat).position))
    expect(new Set(places).size).toBe(4)
  })

})

describe('where a space sits in the scene', () => {
  it('places the circuit on the plane, GO near the viewer on the right', () => {
    expect(cellCenter(0)).toEqual({ x: 10.5, y: 0, z: 10.5 })
    expect(cellCenter(1)).toEqual({ x: 9.5, y: 0, z: 10.5 })
    expect(cellCenter(10)).toEqual({ x: 0.5, y: 0, z: 10.5 })
    expect(cellCenter(20)).toEqual({ x: 0.5, y: 0, z: 0.5 })
    expect(cellCenter(30)).toEqual({ x: 10.5, y: 0, z: 0.5 })
  })

  it('keeps the 40 spaces apart and inside the board', () => {
    const places = new Set<string>()
    for (let index = 0; index < BOARD_SIZE; index += 1) {
      const { x, z } = cellCenter(index)
      places.add(`${x}:${z}`)
      const inside = x >= 0 && x <= GRID_SIZE && z >= 0 && z <= GRID_SIZE
      expect([index, inside]).toEqual([index, true])
    }
    expect(places.size).toBe(BOARD_SIZE)
  })
})

describe('aiming the camera', () => {
  /** Apply a YXZ Euler to the camera's forward axis, in plain arithmetic. */
  function forwardOf(rotation: { x: number; y: number }): Point3 {
    // The camera looks down -Z. A pitch about X, then a yaw about Y, in the
    // order the component declares.
    const afterPitch = { x: 0, y: Math.sin(rotation.x), z: -Math.cos(rotation.x) }
    return {
      x: afterPitch.x * Math.cos(rotation.y) + afterPitch.z * Math.sin(rotation.y),
      y: afterPitch.y,
      z: -afterPitch.x * Math.sin(rotation.y) + afterPitch.z * Math.cos(rotation.y),
    }
  }

  it('aims every seat exactly at the middle of the board', () => {
    // The proof the scene cannot get wrong: the declared rotation, applied to
    // the camera's own forward axis, is the direction to the target.
    for (let seat = 0; seat < 8; seat += 1) {
      const { position, target, rotation } = cameraFor(seat)
      const forward = forwardOf(rotation)
      const length = Math.hypot(target.x - position.x, target.y - position.y, target.z - position.z)
      const expected = {
        x: (target.x - position.x) / length,
        y: (target.y - position.y) / length,
        z: (target.z - position.z) / length,
      }
      expect([seat, rotation.order]).toEqual([seat, 'YXZ'])
      for (const axis of ['x', 'y', 'z'] as const) {
        // A tolerance rather than a rounded equality: the residue of the trig is
        // around 1e-16 and rounding it can land on a signed zero.
        expect([seat, axis, Math.abs(forward[axis] - expected[axis]) < 1e-9]).toEqual([
          seat,
          axis,
          true,
        ])
      }
    }
  })

  it('looks down at the table, never up', () => {
    for (let seat = 0; seat < 8; seat += 1) {
      // A camera above the table aims below the horizon: its pitch is negative.
      expect([seat, cameraFor(seat).rotation.x < 0]).toEqual([seat, true])
    }
  })
})

describe('the shape of the frame decides the view', () => {
  /**
   * Whether a point lands inside the frustum, computed from scratch.
   *
   * Deliberately not `fovForAspect`: this is the oracle, so it rebuilds the
   * camera's basis and the two tangents by its own arithmetic.
   */
  function insideFrame(seat: number, aspect: number, point: Point3): boolean {
    const { position, target, fov } = cameraFor(seat, aspect)
    const forward = {
      x: target.x - position.x,
      y: target.y - position.y,
      z: target.z - position.z,
    }
    const length = Math.hypot(forward.x, forward.y, forward.z)
    const f = { x: forward.x / length, y: forward.y / length, z: forward.z / length }
    const rightLength = Math.hypot(f.z, f.x) || 1
    const r = { x: f.z / rightLength, y: 0, z: -f.x / rightLength }
    const u = {
      x: r.y * f.z - r.z * f.y,
      y: r.z * f.x - r.x * f.z,
      z: r.x * f.y - r.y * f.x,
    }
    const d = { x: point.x - position.x, y: point.y - position.y, z: point.z - position.z }
    const depth = Math.abs(d.x * f.x + d.y * f.y + d.z * f.z)
    const across = Math.abs(d.x * r.x + d.y * r.y + d.z * r.z)
    const vertical = Math.abs(d.x * u.x + d.y * u.y + d.z * u.z)
    const half = (fov * Math.PI) / 360
    return vertical <= Math.tan(half) * depth && across <= Math.tan(half) * aspect * depth
  }

  it("keeps the seat's own corner inside the frame at every aspect", () => {
    // The defect this fixes: a fixed 32 degrees framed a 4:3 screen and cut the
    // near corner off a square phone. The corner is the thing the player must
    // see, so it is what the field of view is solved for.
    for (const aspect of [0.45, 0.62, 0.8, 1, 1.33, 1.78, 2.4]) {
      for (let seat = 0; seat < 4; seat += 1) {
        expect([aspect, seat, insideFrame(seat, aspect, seatCorner(seat))]).toEqual([
          aspect,
          seat,
          true,
        ])
      }
    }
  })

  it('never narrows as the frame gets narrower, and never leaves its clamp', () => {
    // What binds for the seat's own corner is its *vertical* offset -- it sits
    // almost under the camera -- so the field of view is flat across ordinary
    // frames. Narrower never needs less, which is the property that matters.
    const square = cameraFor(0, 1).fov
    expect(cameraFor(0, 0.6).fov).toBeGreaterThanOrEqual(square)
    expect(cameraFor(0, 2.4).fov).toBeLessThanOrEqual(square)
    for (const aspect of [0, 0.02, 1, 12, 400]) {
      const fov = cameraFor(0, aspect).fov
      expect([aspect, fov >= MIN_FOV, fov <= MAX_FOV]).toEqual([aspect, true, true])
    }
  })

  it('divides the horizontal half-angle by the aspect, which is what the term is for', () => {
    // Proved directly, with a point to the side of the axis: a frame twice as wide
    // needs half the horizontal tangent, so it needs a narrower view for it.
    const position = { x: 0, y: 10, z: 20 }
    const target = { x: 0, y: 0, z: 0 }
    const beside = { x: 6, y: 0, z: 0 }
    const square = fovForAspect(position, target, beside, 1)
    const wide = fovForAspect(position, target, beside, 2)
    expect(square).toBeGreaterThan(wide)
    expect(fovForAspect(position, target, beside, 0.5)).toBeGreaterThan(square)
  })

  it('still opens on a close view at a desktop aspect', () => {
    // The framing the owner of the look asked for: close, not a wide establishing
    // shot. The derived field of view has to stay in that neighbourhood.
    expect(cameraFor(0, 4 / 3).fov).toBeGreaterThan(SEAT_FOV - 6)
    expect(cameraFor(0, 4 / 3).fov).toBeLessThan(SEAT_FOV + 14)
  })
})

/**
 * How far to the *right* of the view axis a point sits, signed, in units of its
 * own depth.
 *
 * Rebuilt from the camera's basis by its own arithmetic and not taken from the
 * scene, so it can serve as the oracle for "the board follows the hand". The
 * right vector is ``-r`` because the basis' ``r`` from the frustum formula points
 * to the other side; screen x and this number move together, which is what the
 * capture of the gesture confirmed.
 */
function screenRight(seat: number, point: Point3): number {
  const { position, target } = cameraFor(seat, 4 / 3)
  const forward = {
    x: target.x - position.x,
    y: target.y - position.y,
    z: target.z - position.z,
  }
  const length = Math.hypot(forward.x, forward.y, forward.z)
  const f = { x: forward.x / length, y: forward.y / length, z: forward.z / length }
  const rightLength = Math.hypot(f.z, f.x) || 1
  const right = { x: -f.z / rightLength, y: 0, z: f.x / rightLength }
  const to = {
    x: point.x - position.x,
    y: point.y - position.y,
    z: point.z - position.z,
  }
  const depth = Math.abs(to.x * f.x + to.y * f.y + to.z * f.z)
  return (to.x * right.x + to.y * right.y + to.z * right.z) / depth
}

/** The board turned by ``angle`` about its middle, which is what the scene does. */
function turned(point: Point3, angle: number): Point3 {
  const x = point.x - BOARD_CENTER.x
  const z = point.z - BOARD_CENTER.z
  return {
    x: BOARD_CENTER.x + x * Math.cos(angle) + z * Math.sin(angle),
    y: point.y,
    z: BOARD_CENTER.z - x * Math.sin(angle) + z * Math.cos(angle),
  }
}

describe('turning the table with a drag', () => {
  it('follows the hand for every pixel instead of stepping in quarters', () => {
    // The defect this fixes: the board only moved once the finger crossed a
    // step, so it jumped a quarter at a time. Every intermediate distance now
    // has its own angle, which is what makes the turn continuous.
    expect(dragTurnRadians(0, 80)).toBeCloseTo(0)
    expect(dragTurnRadians(20, 80)).toBeCloseTo(QUARTER_TURN / 4)
    expect(dragTurnRadians(40, 80)).toBeCloseTo(QUARTER_TURN / 2)
    expect(dragTurnRadians(79, 80)).toBeCloseTo((79 / 80) * QUARTER_TURN)
    expect(dragTurnRadians(80, 80)).toBeCloseTo(QUARTER_TURN)
    expect(dragTurnRadians(-120, 80)).toBeCloseTo(-1.5 * QUARTER_TURN)
  })

  it('is linear in the pixels, which is what makes the motion smooth', () => {
    for (const pixels of [-300, -81, -1, 0, 1, 37, 80, 300]) {
      expect([pixels, dragTurnRadians(pixels, 80)]).toEqual([
        pixels,
        (pixels / 80) * QUARTER_TURN,
      ])
    }
  })

  it('refuses a step that would divide by zero instead of returning infinity', () => {
    expect([dragTurnRadians(100, 0), dragTurnRadians(100, -5)]).toEqual([0, 0])
  })

  it('moves the near corner the way the hand went, for every seat', () => {
    // The defect this fixes: the sign was inverted, so dragging left turned the
    // board right. Projecting the seat's own corner before and after a drag to
    // the right is the oracle -- no reading of the implementation's own sign is
    // involved, so this cannot agree with a wrong sign by construction.
    const dragged = dragTurnRadians(40, 80)
    for (const { seat } of CORNERS) {
      const corner = seatCorner(seat)
      const before = screenRight(seat, corner)
      const after = screenRight(seat, turned(corner, dragged))
      expect([seat, after > before]).toEqual([seat, true])
      // And a drag the other way moves it back, so the gesture is symmetric.
      const back = screenRight(seat, turned(corner, -dragged))
      expect([seat, back < before]).toEqual([seat, true])
    }
  })
})

describe('the middle of the board is printed for the seat', () => {
  it('turns the print so the seat reads it upright, on every corner', () => {
    // A plane lying flat with no yaw maps the top of its texture to world -z. The
    // seat reads "up" as the direction from its own corner towards the middle, so
    // that is where the top of the texture has to point: the middle prints
    // upright at the table's resting angle and turns with the board after that.
    for (const { seat } of CORNERS) {
      const angle = centrePrintRotation(seat)
      const up = { x: -Math.sin(angle), z: -Math.cos(angle) }
      const corner = seatCorner(seat)
      const toward = { x: BOARD_CENTER.x - corner.x, z: BOARD_CENTER.z - corner.z }
      const length = Math.hypot(toward.x, toward.z)
      expect([
        seat,
        Math.abs(up.x - toward.x / length) < 1e-9,
        Math.abs(up.z - toward.z / length) < 1e-9,
      ]).toEqual([seat, true, true])
    }
  })
})

describe('turning the table towards a piece', () => {
  it('puts a seat\'s own corner nearest the camera at the printed angle', () => {
    // The camera stands outside the seat's corner, so the board already faces
    // that seat at angle zero: the automatic turn must not move it at all.
    for (const { seat } of CORNERS) {
      expect([seat, Math.abs(turnToFace(seat, seatCorner(seat))) < 1e-9]).toEqual([seat, true])
    }
  })

  it('turns half a turn to face the corner across the board', () => {
    for (const { seat } of CORNERS) {
      const opposite = cellCenter(((seat + 2) % 4) * 10)
      const turned = Math.abs(turnToFace(seat, opposite))
      expect([seat, Math.abs(turned - Math.PI) < 1e-9]).toEqual([seat, true])
    }
  })

  it('takes the short way round instead of spinning a full turn', () => {
    // The board's angle accumulates, so a target has to be moved to the copy
    // nearest what the eye is looking at, or the table would sweep the long way.
    const turn = Math.PI * 2
    expect(nearestTurn(0.1, 0.2)).toBeCloseTo(0.1)
    expect(nearestTurn(0.1, turn - 0.2)).toBeCloseTo(0.1 + turn)
    expect(nearestTurn(turn - 0.2, 0.1)).toBeCloseTo(-0.2)
    // And the chosen copy is always within half a turn of the current angle.
    for (const [target, current] of [
      [0.1, 3.0],
      [2.5, -2.9],
      [Math.PI, 0],
      [-Math.PI, 0.4],
    ]) {
      expect(Math.abs(nearestTurn(target, current) - current)).toBeLessThanOrEqual(Math.PI + 1e-9)
    }
  })

  it('measures the camera on the same ray as the seat corner', () => {
    for (const { seat } of CORNERS) {
      const corner = seatCorner(seat)
      const azimuth = Math.atan2(corner.z - BOARD_CENTER.z, corner.x - BOARD_CENTER.x)
      const measured = seatAzimuth(seat)
      const delta = Math.atan2(Math.sin(measured - azimuth), Math.cos(measured - azimuth))
      expect([seat, Math.abs(delta) < 1e-9]).toEqual([seat, true])
    }
  })
})

describe('the camera of a printed section', () => {
  /** The ground the atlas gives the two section plates (S5, T10). */
  const MESA = { x: 0, y: 64, width: 320, height: 288 }
  const CARTERA = { x: 320, y: 64, width: 320, height: 288 }
  const rectOf = (pane: 'mesa' | 'cartera') => (pane === 'mesa' ? MESA : CARTERA)

  /** The four world corners of a console rect at a given turn, rebuilt from scratch. */
  function sectionCorners(
    rect: { x: number; y: number; width: number; height: number },
    angle: number,
  ): Point3[] {
    const plateHeight = (CONSOLE_PLACE.width * CONSOLE_SIZE.height) / CONSOLE_SIZE.width
    const px = CONSOLE_PLACE.position[0]
    const pz = CONSOLE_PLACE.position[2]
    const corner = (tx: number, ty: number): Point3 => {
      const localX = px + (tx / CONSOLE_SIZE.width - 0.5) * CONSOLE_PLACE.width
      const localZ = pz + (0.5 - ty / CONSOLE_SIZE.height) * plateHeight
      const dx = localX - BOARD_CENTER.x
      const dz = localZ - BOARD_CENTER.z
      return {
        x: BOARD_CENTER.x + dx * Math.cos(angle) + dz * Math.sin(angle),
        y: BOARD_TOP,
        z: BOARD_CENTER.z - dx * Math.sin(angle) + dz * Math.cos(angle),
      }
    }
    return [
      corner(rect.x, rect.y),
      corner(rect.x + rect.width, rect.y),
      corner(rect.x + rect.width, rect.y + rect.height),
      corner(rect.x, rect.y + rect.height),
    ]
  }

  /** Whether a point lands inside a placed camera's frustum, computed from scratch. */
  function insidePlacedFrame(placed: SeatCamera, aspect: number, point: Point3): boolean {
    const { position, target, fov } = placed
    const forward = {
      x: target.x - position.x,
      y: target.y - position.y,
      z: target.z - position.z,
    }
    const length = Math.hypot(forward.x, forward.y, forward.z)
    const f = { x: forward.x / length, y: forward.y / length, z: forward.z / length }
    const rightLength = Math.hypot(f.z, f.x) || 1
    const r = { x: f.z / rightLength, y: 0, z: -f.x / rightLength }
    const u = {
      x: r.y * f.z - r.z * f.y,
      y: r.z * f.x - r.x * f.z,
      z: r.x * f.y - r.y * f.x,
    }
    const d = { x: point.x - position.x, y: point.y - position.y, z: point.z - position.z }
    const depth = Math.abs(d.x * f.x + d.y * f.y + d.z * f.z)
    const across = Math.abs(d.x * r.x + d.y * r.y + d.z * r.z)
    const vertical = Math.abs(d.x * u.x + d.y * u.y + d.z * u.z)
    const half = (fov * Math.PI) / 360
    return vertical <= Math.tan(half) * depth && across <= Math.tan(half) * aspect * depth
  }

  it('keeps the seat camera for the board tab, whatever the turn', () => {
    for (const angle of [0, 0.7, Math.PI, -1.2]) {
      expect(sectionCamera(1, 'tablero', 4 / 3, angle)).toEqual(cameraFor(1, 4 / 3))
    }
  })

  it('aims at the centre of the section plate, mapped from the atlas', () => {
    // MESA centre is texture (160, 208): with the plate 8 wide at [5.5, 13.4],
    // that is x = 2.75 and z = 13.4 + (0.5 - 208 / 512) * 4 = 13.775.
    const { target } = sectionCamera(0, 'mesa', 4 / 3, 0)

    expect(target.x).toBeCloseTo(2.75, 9)
    expect(target.y).toBeCloseTo(BOARD_TOP, 9)
    expect(target.z).toBeCloseTo(13.775, 9)
  })

  it('aims each section at its own plate', () => {
    const mesa = sectionCamera(0, 'mesa', 4 / 3, 0).target
    const cartera = sectionCamera(0, 'cartera', 4 / 3, 0).target

    expect(cartera.x).toBeCloseTo(5.25, 9)
    expect(cartera.x).not.toBeCloseTo(mesa.x, 3)
  })

  it('carries the section with the turn of the board', () => {
    const quarter = sectionCamera(0, 'cartera', 4 / 3, Math.PI / 2).target

    expect(quarter.x).toBeCloseTo(13.775, 9)
    expect(quarter.z).toBeCloseTo(5.75, 9)
  })

  it('frames the whole section inside the frame at every aspect', () => {
    for (const aspect of [0.45, 0.62, 1, 1.33, 1.78, 2.4]) {
      for (const pane of ['mesa', 'cartera'] as const) {
        const placed = sectionCamera(0, pane, aspect, 0)
        for (const corner of sectionCorners(rectOf(pane), 0)) {
          expect([aspect, pane, insidePlacedFrame(placed, aspect, corner)]).toEqual([
            aspect,
            pane,
            true,
          ])
        }
      }
    }
  })

  it('stands outside the table, above its section, looking down at it', () => {
    for (const pane of ['mesa', 'cartera'] as const) {
      const placed = sectionCamera(0, pane, 4 / 3, 0)
      const targetOut = Math.hypot(placed.target.x - BOARD_CENTER.x, placed.target.z - BOARD_CENTER.z)
      const cameraOut = Math.hypot(placed.position.x - BOARD_CENTER.x, placed.position.z - BOARD_CENTER.z)

      expect(placed.position.y).toBeGreaterThan(placed.target.y)
      expect(placed.rotation.x).toBeLessThan(0)
      expect(cameraOut).toBeGreaterThan(targetOut)
    }
  })
})

describe('the fixed isometric camera', () => {
  function insideIso(aspect: number, point: Point3): boolean {
    const { position, target, fov } = isoCamera(aspect)
    const forward = {
      x: target.x - position.x,
      y: target.y - position.y,
      z: target.z - position.z,
    }
    const length = Math.hypot(forward.x, forward.y, forward.z)
    const f = { x: forward.x / length, y: forward.y / length, z: forward.z / length }
    const rightLength = Math.hypot(f.z, f.x) || 1
    const r = { x: f.z / rightLength, y: 0, z: -f.x / rightLength }
    const u = {
      x: r.y * f.z - r.z * f.y,
      y: r.z * f.x - r.x * f.z,
      z: r.x * f.y - r.y * f.x,
    }
    const d = { x: point.x - position.x, y: point.y - position.y, z: point.z - position.z }
    const depth = Math.abs(d.x * f.x + d.y * f.y + d.z * f.z)
    const across = Math.abs(d.x * r.x + d.y * r.y + d.z * r.z)
    const vertical = Math.abs(d.x * u.x + d.y * u.y + d.z * u.z)
    const half = (fov * Math.PI) / 360
    return vertical <= Math.tan(half) * depth && across <= Math.tan(half) * aspect * depth
  }

  const corners: Point3[] = [
    { x: 0, y: 0, z: 0 },
    { x: GRID_SIZE, y: 0, z: 0 },
    { x: GRID_SIZE, y: 0, z: GRID_SIZE },
    { x: 0, y: 0, z: GRID_SIZE },
  ]

  it('stands over the board diagonal, above the table, looking down at its middle', () => {
    const placed = isoCamera(4 / 3)
    const dx = placed.position.x - BOARD_CENTER.x
    const dy = placed.position.y
    const dz = placed.position.z - BOARD_CENTER.z
    const distance = Math.hypot(dx, dy, dz)
    const elevation = (Math.asin(dy / distance) * 180) / Math.PI

    expect(dx).toBeGreaterThan(0)
    expect(dx).toBeCloseTo(dz, 6)
    expect(elevation).toBeCloseTo(38, 6)
    expect(placed.rotation.x).toBeLessThan(0)
    expect(placed.target).toEqual({ x: BOARD_CENTER.x, y: 0, z: BOARD_CENTER.z })
  })

  it('frames the whole board at every aspect', () => {
    for (const aspect of [0.45, 0.62, 1, 1.33, 1.78, 2.4]) {
      for (const corner of corners) {
        expect([aspect, insideIso(aspect, corner)]).toEqual([aspect, true])
      }
    }
  })
})
