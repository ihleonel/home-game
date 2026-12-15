/**
 * The low-poly city around the board (T6-T8 of ``monopoly-go-look.md``): the
 * sidewalk the board rests on, one row of blocks per side with painted windows,
 * trees and lamps. Everything is primitive geometry with canvas textures; the
 * layout is pure data in ``scenery.ts``.
 */

import { useEffect, useMemo } from 'react'
import { CanvasTexture } from 'three'
import { GRID_SIZE } from '../grid'
import { sceneryLayout } from '../scenery'
import { toTexture } from './canvasTexture'

/** The street level: the table plane sits just below the sidewalk's top. */
const STREET_Y = -0.12

/** A shared tile of facade windows, multiplied by each block's tone. */
function windowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('no 2d context for the windows')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = '#5a5348'
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      ctx.fillRect(6 + col * 20, 6 + row * 15, 12, 9)
    }
  }
  return toTexture(canvas, 2)
}

export function CityScenery() {
  const layout = useMemo(() => sceneryLayout(), [])
  const windows = useMemo(() => windowTexture(), [])
  useEffect(() => () => windows.dispose(), [windows])
  const centre = GRID_SIZE / 2
  return (
    <group>
      <mesh position={[centre, layout.sidewalk.y, centre]} receiveShadow>
        <boxGeometry args={[layout.sidewalk.size, layout.sidewalk.thickness, layout.sidewalk.size]} />
        <meshStandardMaterial color="#d8d2c6" roughness={0.95} />
      </mesh>
      {layout.blocks.map((block, index) => (
        <group key={index} position={[block.x, STREET_Y, block.z]}>
          <mesh castShadow position={[0, block.height / 2, 0]} receiveShadow>
            <boxGeometry args={[block.width, block.height, block.depth]} />
            <meshStandardMaterial color={block.tone} map={windows} roughness={0.85} />
          </mesh>
          <mesh position={[0, block.height + 0.07, 0]}>
            <boxGeometry args={[block.width + 0.1, 0.14, block.depth + 0.1]} />
            <meshStandardMaterial color={block.roof} roughness={0.9} />
          </mesh>
        </group>
      ))}
      {layout.trees.map((tree, index) => (
        <group key={index} position={[tree.x, STREET_Y, tree.z]} scale={tree.scale}>
          <mesh castShadow position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.1, 0.13, 0.5, 8]} />
            <meshStandardMaterial color="#8a5a2e" roughness={0.9} />
          </mesh>
          {tree.round ? (
            <mesh castShadow position={[0, 0.72, 0]}>
              <sphereGeometry args={[0.36, 12, 10]} />
              <meshStandardMaterial color="#2fbe48" roughness={0.8} />
            </mesh>
          ) : (
            <mesh castShadow position={[0, 0.8, 0]}>
              <coneGeometry args={[0.34, 0.8, 10]} />
              <meshStandardMaterial color="#2f9e5b" roughness={0.8} />
            </mesh>
          )}
        </group>
      ))}
      {layout.lamps.map((lamp, index) => (
        <group key={index} position={[lamp.x, STREET_Y, lamp.z]}>
          <mesh castShadow position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.045, 0.06, 1.6, 8]} />
            <meshStandardMaterial color="#4a4038" roughness={0.7} />
          </mesh>
          <mesh position={[0, 1.66, 0]}>
            <sphereGeometry args={[0.14, 12, 10]} />
            <meshStandardMaterial color="#ffd978" emissive="#ffd978" emissiveIntensity={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
