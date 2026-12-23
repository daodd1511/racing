import { memo, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Object3D, type InstancedMesh } from "three";
import type { Course } from "../types";
import type { Vector3 } from "../../race/types";

interface Piece {
  position: Vector3;
  size: Vector3;
  color: string;
  tilt?: number;
}

const navy = "#233854",
  cream = "#ffefc6",
  coral = "#e6422c",
  yellow = "#ffbe28";
const palette = [coral, cream, "#4b8ece", yellow, "#2bb09d", "#eb718c", navy];

function scenery(course: Course) {
  const blocks: Piece[] = [],
    crowd: Piece[] = [],
    round: Piece[] = [],
    peaks: Piece[] = [],
    flags: Piece[] = [];
  const base = (-course.board.bayHeight * course.board.rows) / 2 - 0.7;
  const panel = (position: Vector3, size: Vector3, color: string, tilt = 0) =>
    blocks.push({ position, size, color, tilt });
  const sphere = (position: Vector3, r: number, color: string) =>
    round.push({ position, size: [r, r, r], color });
  for (const { spec, slotIndex } of course.modules) {
    const { bounds, entry, exit } = spec.footprint;
    const x = (bounds.min[0] + bounds.max[0]) / 2;
    const y = (entry.position[1] + exit.position[1]) / 2;
    const z = bounds.min[2] - 0.42;
    const accent = [coral, "#118a94", "#305699"][slotIndex % 3];
    const width = Math.min(1.64, bounds.max[0] - bounds.min[0] - 0.14);
    for (const sign of [-1, 1]) {
      panel([x + sign * width * 0.4, y - 0.028, z - 0.15], [0.055, 0.56, 0.07], navy);
      panel([x + sign * width * 0.4, y - 0.29, z + 0.18], [0.055, 0.048, 0.74], navy);
      panel([x + sign * width * 0.47, y + 0.3, z - 0.28], [0.014, 0.84, 0.014], cream);
      panel([x + sign * width * 0.47, y + 0.525, z - 0.28], [0.016, 0.39, 0.016], navy);
      sphere([x + sign * width * 0.47, y + 0.725, z - 0.28], 0.021, yellow);
    }
    for (let tier = 0; tier < 3; tier++) {
      const h = y + 0.03 + tier * 0.105,
        d = z - 0.115 * tier;
      panel([x, h, d], [width, 0.115, 0.126], tier === 1 ? cream : accent);
      const seats = Math.floor(width / 0.098);
      for (let i = 0; i < seats; i++) {
        const seed = slotIndex * 17 + tier * 13 + i * 7;
        if (seed % 11 === 0) continue;
        const cx = x + (i - (seats - 1) / 2) * 0.098;
        const r = 0.033 + 0.003 * (seed % 4);
        crowd.push({
          position: [cx, h + 0.057 + r, d],
          size: [r, r, r],
          color: palette[(seed + i * 3) % palette.length],
        });
      }
    }
    panel([x, y - 0.064, z + 0.024], [width, 0.085, 0.085], navy);
    for (let i = 0; i < 14; i++) {
      const t = (i + 0.5) / 14;
      const slope = (-0.085 * Math.PI * Math.cos(t * Math.PI)) / (width * 0.94);
      panel(
        [x + width * 0.94 * (t - 0.5), y + 0.71 - 0.085 * Math.sin(t * Math.PI), z - 0.28],
        [((width * 0.94) / 14) * Math.hypot(1, slope), 0.005, 0.005],
        navy,
        Math.atan(slope),
      );
      flags.push({
        position: [
          x + width * 0.94 * (t - 0.5),
          y + 0.66 - 0.085 * Math.sin(t * Math.PI),
          z - 0.28,
        ],
        size: [width * 0.061, 0.103, 0.012],
        color: [coral, cream, yellow, accent][i % 4],
      });
      for (let j = 0; j < 2; j++)
        panel(
          [x + width * (t - 0.5), y - 0.08 + j * 0.034, z + 0.069],
          [width / 14, 0.034, 0.007],
          (i + j) % 2 ? navy : cream,
        );
    }

    for (const side of [-1, 1]) {
      const px = x + side * (width / 2 + 0.18);
      const height = 0.75 + 0.13 * (slotIndex % 4);
      panel([px, y - 0.22, z - 0.6], [0.085, 1.06, 0.085], "#68453a");
      for (let layer = 0; layer < 3; layer++)
        peaks.push({
          position: [px, y + 0.18 + layer * height * 0.26, z - 0.6],
          size: [0.28 - layer * 0.047, height * 0.69, 0.28 - layer * 0.047],
          color: ["#186657", "#228166", "#52a578"][layer],
        });
    }
  }
  for (let i = 0; i < 54; i++) {
    const angle = (2 * Math.PI * i) / 54;
    const x = 26 * Math.cos(angle),
      z = 20 * Math.sin(angle);
    const height = 11 + Math.sin(i * 7.4) * 4.3;
    peaks.push({
      position: [x, base + height / 2, z],
      size: [5, height, 5],
      color: ["#518997", "#689e9c", "#47858c"][i % 3],
    });
    peaks.push({
      position: [x, base + height * 0.9, z],
      size: [1.03, height * 0.205, 1.03],
      color: "#fff9ed",
    });
    if (i % 3 === 0)
      for (let j = 0; j < 3; j++)
        round.push({
          position: [x * 0.78 + j * 0.85, 6 + (i % 5) * 1.3 + 0.3 * (j % 2), z * 0.78],
          size: [1.25, 0.55 + (j % 2) * 0.33, 0.82],
          color: "#fffcf1",
        });
  }
  return { blocks, crowd, round, peaks, flags };
}

function Batch({
  pieces,
  children,
  wave = false,
}: {
  pieces: Piece[];
  children: ReactNode;
  wave?: boolean;
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const obj = new Object3D(),
      color = new Color();
    pieces.forEach(({ position, size, color: tint, tilt }, index) => {
      obj.position.set(...position);
      obj.scale.set(...size);
      obj.rotation.z = tilt ?? 0;
      obj.updateMatrix();
      mesh.setMatrixAt(index, obj.matrix);
      mesh.setColorAt(index, color.set(tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [pieces]);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!wave || !mesh) return;
    const time = clock.elapsedTime * 3;
    for (let i = 0; i < pieces.length; i++) {
      const [x, y] = pieces[i].position;
      const jump = Math.max(0, Math.sin(time - 4 * x) - 0.72);
      mesh.instanceMatrix.array[i * 16 + 13] = y + 0.19 * jump;
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, pieces.length]}>
      {children}
      <meshStandardMaterial roughness={0.75} flatShading />
    </instancedMesh>
  );
}

export const Festival = memo(function Festival({ course }: { course: Course }) {
  const { blocks, crowd, round, peaks, flags } = useMemo(() => scenery(course), [course]);
  return (
    <group name="trackside-festival">
      <Batch pieces={blocks}>
        <boxGeometry />
      </Batch>
      <Batch pieces={crowd} wave>
        <icosahedronGeometry args={[1, 1]} />
      </Batch>
      <Batch pieces={round}>
        <icosahedronGeometry args={[1, 1]} />
      </Batch>
      <Batch pieces={peaks}>
        <coneGeometry args={[1, 1, 8]} />
      </Batch>
      <Batch pieces={flags}>
        <cylinderGeometry args={[0.5, 0, 1, 4]} />
      </Batch>
    </group>
  );
});
