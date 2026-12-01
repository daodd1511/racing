import { useEffect, useMemo } from "react";
import * as THREE from "three";

import type { BoardSpec } from "../types";
import type { Vector3 } from "../../race/types";

const BACKSTOP_DEPTH = 0.08;
const HOLE_RADIUS_RATIO = 0.16;
const HOLE_SURFACE_OFFSET = 0.0005;
const BOARD_MATERIAL = Object.freeze({ color: "#20262c", metalness: 0.16, roughness: 0.72 });
const HOLE_COLOR = "#11161b";

export interface BoardGrid {
  readonly columns: number;
  readonly rows: number;
}

export interface BoardProps {
  readonly board: BoardSpec;
}

export function gridForBoard(board: BoardSpec): BoardGrid {
  const width = board.bounds.max[0] - board.bounds.min[0];
  const height = board.bounds.max[1] - board.bounds.min[1];
  return Object.freeze({
    columns: Math.round(width / board.cellPitch),
    rows: Math.round(height / board.cellPitch),
  });
}

export function holePositionsForBoard(board: BoardSpec): readonly Vector3[] {
  const grid = gridForBoard(board);
  const z = board.bounds.min[2] + HOLE_SURFACE_OFFSET;
  const positions: Vector3[] = [];

  for (let row = 0; row < grid.rows; row += 1) {
    const y = board.bounds.min[1] + (row + 0.5) * board.cellPitch;
    for (let column = 0; column < grid.columns; column += 1) {
      positions.push([board.bounds.min[0] + (column + 0.5) * board.cellPitch, y, z]);
    }
  }

  return Object.freeze(positions);
}

/** Render-only Board backstop. The grid shares `BoardSpec.cellPitch` with
 * Course occupancy, so it never changes when a seed swaps Module roles. */
export function Board({ board }: BoardProps) {
  const width = board.bounds.max[0] - board.bounds.min[0];
  const height = board.bounds.max[1] - board.bounds.min[1];
  const centerX = (board.bounds.min[0] + board.bounds.max[0]) / 2;
  const centerY = (board.bounds.min[1] + board.bounds.max[1]) / 2;
  const backstopZ = board.bounds.min[2] - BACKSTOP_DEPTH / 2;

  const gridTexture = useMemo(() => {
    const size = 64;
    const pixels = new Uint8Array(size * size * 4);
    const base = new THREE.Color(BOARD_MATERIAL.color);
    const hole = new THREE.Color(HOLE_COLOR);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const color =
          Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) < size * HOLE_RADIUS_RATIO
            ? hole
            : base;
        pixels.set([255 * color.r, 255 * color.g, 255 * color.b, 255], 4 * (y * size + x));
      }
    const texture = new THREE.DataTexture(pixels, size, size);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(width / board.cellPitch, height / board.cellPitch);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }, [width, height, board.cellPitch]);
  useEffect(() => () => gridTexture.dispose(), [gridTexture]);

  return (
    <group name="course-board">
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[centerX, (-board.rows * board.bayHeight) / 2 - 0.7, 0]}
      >
        <planeGeometry args={[width * 2, height * 4]} />
        <meshStandardMaterial color="#526f60" roughness={1} />
      </mesh>
      {[0, 1, 2, 3].map((tier) => (
        <mesh
          key={tier}
          position={[
            centerX,
            (-board.rows * board.bayHeight) / 2 - 0.55 + tier * 0.26,
            -4.8 - tier * 0.6,
          ]}
        >
          <boxGeometry args={[board.columns * board.bayWidth + 6, 0.32 + tier * 0.3, 0.65]} />
          <meshStandardMaterial color={tier % 2 === 0 ? "#b34e3f" : "#d9d3bb"} roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[centerX, centerY, backstopZ]} receiveShadow>
        <boxGeometry args={[width, height, BACKSTOP_DEPTH]} />
        <meshStandardMaterial {...BOARD_MATERIAL} color="white" map={gridTexture} />
      </mesh>
    </group>
  );
}
