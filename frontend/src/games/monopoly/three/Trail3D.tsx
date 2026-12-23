/**
 * The soft trail a figure leaves behind after a throw (the scene's part of
 * ``trail.ts`` and ``trailRibbon.ts``).
 *
 * ``trail.ts`` decides which pieces of the hop are visible and how strong each
 * one is; ``trailRibbon.ts`` lays them out as vertices. This component owns what
 * is left: one mesh per seat, its preallocated buffers, and the frame loop that
 * rewrites them while the trail is alive.
 *
 * **Why a camera-facing ribbon.** The ribbon's lanes run along the camera's right
 * vector (``trailRibbon.ts`` explains the maths). A flat ribbon laid along the
 * path would turn edge-on as the figure walks toward or away from the viewer and
 * vanish; billboarding it keeps it readable from every seat.
 *
 * **Why the buffers are preallocated.** The canvas renders on demand
 * (``frameloop="demand"``), so this component cannot allocate a new geometry on
 * every frame without also reallocating the GPU buffer. Each seat gets one pool
 * sized for the longest possible throw; a frame only rewrites the vertices it
 * needs and moves the draw range to match.
 *
 * **Why DoubleSide and no depth write.** Half of the billboarded quads wind away
 * from the camera, so a single-sided material would cull them, and a soft,
 * fading trail should not punch holes in what is drawn behind it.
 *
 * **Why no frustum culling.** The pool's bounding box is computed from the
 * preallocated positions, not the live ones, so the ribbon would be culled while
 * it moves through the view.
 *
 * The trail lives in the board's own turned space: this component is mounted
 * inside the rotating board, and the vertices it writes are board-local, the same
 * space ``cellCenter`` returns. The camera's right vector is therefore converted
 * into that space before the ribbon is laid out.
 */

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three'
import type { Group } from 'three'
import { trailLifeMs, trailSegments } from './trail'
import { TRAIL_RIBBON_VERTICES, trailRibbonIndices, writeTrailRibbon } from './trailRibbon'
import type { WalkPlan } from './walk'

/**
 * One throw's trail, as the table records it. A structural twin of the walk the
 * table animates, kept separately so the trail can outlive the walk and fade.
 */
export type TrailRun = { plan: WalkPlan; start: number; startedAt: number }

/** The colour a seat's trail takes when its tone is unknown. */
const FALLBACK_TONE = '#56516a'

/** The buffers and the material one seat's trail is drawn with. */
type Pool = {
  positions: Float32Array
  colors: Float32Array
  geometry: BufferGeometry
  material: MeshBasicMaterial
}

/**
 * Draws the trail of every seat that has one.
 *
 * ``trails`` is written by the table and read here: a seat is in it while its
 * trail still has pieces to show, and is removed by this component the frame its
 * last piece has faded.
 */
export function Trail3D({
  seats,
  trails,
  baseY,
}: {
  seats: readonly { seat: string; tone: string | null }[]
  trails: RefObject<Map<string, TrailRun>>
  baseY: number
}) {
  const invalidate = useThree((state) => state.invalidate)
  const group = useRef<Group>(null)
  const meshes = useRef(new Map<string, Mesh>())
  const scratch = useMemo(() => ({ quaternion: new Quaternion(), right: new Vector3() }), [])

  // The pools follow the set of seat ids, not the seat objects: the table hands
  // in a fresh array on every render, and a pool rebuilt each time would throw
  // away the buffers the GPU already holds. The key is a string so the memo has a
  // stable identity across those renders.
  const seatKey = JSON.stringify(seats.map((entry) => entry.seat))
  const seatIds = useMemo(() => JSON.parse(seatKey) as string[], [seatKey])
  const pools = useMemo(() => {
    const built = new Map<string, Pool>()
    for (const seat of seatIds) {
      const positions = new Float32Array(TRAIL_RIBBON_VERTICES * 3)
      const colors = new Float32Array(TRAIL_RIBBON_VERTICES * 4)
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new BufferAttribute(positions, 3))
      geometry.setAttribute('color', new BufferAttribute(colors, 4))
      geometry.setIndex(new BufferAttribute(trailRibbonIndices(), 1))
      geometry.setDrawRange(0, 0)
      const material = new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        side: DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
      built.set(seat, { positions, colors, geometry, material })
    }
    return built
  }, [seatIds])

  useEffect(
    () => () => {
      for (const pool of pools.values()) {
        pool.geometry.dispose()
        pool.material.dispose()
      }
    },
    [pools],
  )

  // The tone of each seat as the linear colour the vertices expect. ``Color``
  // converts the sRGB hex into the working colour space, which is what vertex
  // colours are read in.
  // Cheap enough to rebuild whenever the table hands in a new roster array (six
  // seats at most), so it depends on the array itself and needs no string key.
  const rgbs = useMemo(() => {
    const built = new Map<string, [number, number, number]>()
    for (const { seat, tone } of seats) {
      const c = new Color(tone ?? FALLBACK_TONE)
      built.set(seat, [c.r, c.g, c.b])
    }
    return built
  }, [seats])

  useFrame((state) => {
    if (trails.current.size === 0) return
    const now = performance.now()

    // The camera's right vector, expressed in the board's local space: the
    // component lives under the turning board, so the world vector must be
    // rotated back by the board's own rotation before it lays out the ribbon.
    const { quaternion, right } = scratch
    state.camera.getWorldQuaternion(quaternion)
    right.set(1, 0, 0).applyQuaternion(quaternion)
    if (group.current !== null) {
      group.current.getWorldQuaternion(quaternion)
      right.applyQuaternion(quaternion.invert())
    }

    for (const [seat, run] of Array.from(trails.current)) {
      const mesh = meshes.current.get(seat)
      const pool = pools.get(seat)
      const rgb = rgbs.get(seat)
      if (mesh === undefined || pool === undefined || rgb === undefined) {
        trails.current.delete(seat)
        continue
      }
      const elapsed = now - run.startedAt
      // Only the end of the trail's life releases the seat. An empty list is not
      // "done": the dice are still falling and the first instant is empty too.
      if (elapsed >= trailLifeMs(run.plan)) {
        mesh.visible = false
        pool.geometry.setDrawRange(0, 0)
        trails.current.delete(seat)
        continue
      }
      const segments = trailSegments(run.plan, run.start, elapsed)
      if (segments.length === 0) {
        mesh.visible = false
        pool.geometry.setDrawRange(0, 0)
        continue
      }
      const written = writeTrailRibbon(segments, right, baseY, rgb, pool.positions, pool.colors)
      pool.geometry.setDrawRange(0, written * 2)
      pool.geometry.attributes.position.needsUpdate = true
      pool.geometry.attributes.color.needsUpdate = true
      mesh.visible = true
    }

    // A trail still has pieces to fade: ask for the next frame. Once the map is
    // empty nothing asks, and the demand-driven canvas goes back to sleep.
    if (trails.current.size > 0) invalidate()
  })

  return (
    <group ref={group}>
      {seats.map(({ seat }) => {
        const pool = pools.get(seat)
        if (pool === undefined) return null
        return (
          <mesh
            key={seat}
            ref={(node: Mesh | null) => {
              if (node === null) meshes.current.delete(seat)
              else meshes.current.set(seat, node)
            }}
            geometry={pool.geometry}
            material={pool.material}
            visible={false}
            frustumCulled={false}
          />
        )
      })}
    </group>
  )
}
