/**
 * The console on the table: one plane carrying the whole atlas.
 *
 * Every control of the match used to be a DOM node over the scene, which is the
 * hybrid ``monopoly-full-3d.md`` retires (S1, S2). Here the console is a single
 * ``planeGeometry`` with one texture: no mesh per button, no second layout, and
 * the press resolves against the very rects the painter drew (S7).
 *
 * The bridge in both directions lives elsewhere and is already pinned: the atlas
 * paints the plates in the model's order (``consoleTexture``), and the pick
 * modules turn the plane's ``uv`` into the model's point (``consolePick``). This
 * file only places the plane, keeps its texture alive and reports the press.
 *
 * Not covered by the suite on purpose: it mounts a WebGL canvas, which the
 * DOM-less harness cannot do. ``tsc`` and the visual review stand in for it.
 */

import type { ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { CONSOLE_SIZE } from '../console'
import type { ConsoleModel } from '../surface'
import { consoleTexture } from './consoleTexture'
import type { UvPoint } from './consolePick'

type Console3DProps = {
  model: ConsoleModel
  /** Where the plate sits. The caller owns it, because the seat decides it. */
  position: [number, number, number]
  /** Width of the plate in board units; its height follows the texture's aspect. */
  width: number
  /** The texture's own size in pixels; the console's atlas unless told otherwise. */
  size?: { width: number; height: number }
  rotation?: [number, number, number]
  /**
   * Where a press landed on the plate, in the plane's ``uv``. When absent the
   * plate is read-only; what the point means is resolved by the caller through
   * the pure pick rules.
   */
  onPress?: (uv: UvPoint) => void
}

/** The plate's height for a given width, so the texture is never stretched. */
function plateHeight(width: number, size: { width: number; height: number }): number {
  return (width * size.height) / size.width
}

export function Console3D({
  model,
  position,
  width,
  size = CONSOLE_SIZE,
  rotation = [-Math.PI / 2, 0, 0],
  onPress,
}: Console3DProps) {
  // The model is rebuilt from the view on every render, so its identity changes
  // while its content usually does not. The serialized form is the honest key:
  // it repaints exactly when what the console says changes, and not on the fresh
  // object a poll brings with the same match.
  const key = useMemo(() => JSON.stringify(model), [model])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const texture = useMemo(() => consoleTexture(model, size), [key, size.width, size.height])

  // A texture per state of the match would leak one 1024x512 canvas each time;
  // the set a repaint replaced leaves after the commit that replaced it, because
  // the frame on screen may still be sampling it.
  useEffect(() => () => texture.dispose(), [texture])

  return (
    <mesh
      onClick={
        onPress === undefined
          ? undefined
          : (event: ThreeEvent<MouseEvent>) => {
              event.stopPropagation()
              if (event.uv === undefined) return
              onPress(event.uv)
            }
      }
      position={position}
      receiveShadow
      rotation={rotation}
    >
      <planeGeometry args={[width, plateHeight(width, size)]} />
      <meshStandardMaterial map={texture} roughness={0.9} />
    </mesh>
  )
}
