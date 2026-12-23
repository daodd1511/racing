import { Euler, Quaternion } from "three";
import type { ColliderSpec, KinematicTransform, Shape, VisualSpec } from "./types";
import type { Vector3 } from "../race/types";

export const coral = "#fa543b";
export const gold = "#ffbe22";
export const teal = "#00b7aa";
export const ink = "#18334f";
export const paper = "#fff1c9";
export const LENGTH = 1.8;
export const PITCH = 0.17;

export function turn(y = 0, x = 0, z = 0) {
  return new Quaternion().setFromEuler(new Euler(x, y, z)).toArray();
}

export function box(x: number, y: number, z: number): Shape {
  return { kind: "cuboid", halfExtents: [x / 2, y / 2, z / 2] };
}

type Pose = Pick<VisualSpec, "position" | "rotation">;
type Motion = (seconds: number) => Pose;

export function mechanism() {
  const visuals: VisualSpec[] = [];
  const colliders: ColliderSpec[] = [];
  const motion: Array<(seconds: number) => KinematicTransform> = [];
  function part(
    shape: Shape,
    color: string,
    position: Vector3,
    rotation = turn(),
    move?: Motion,
    solid = true,
  ) {
    const id = "part-" + visuals.length;
    const pose = move?.(0) ?? { position, rotation };
    const geometry = { id, shape, ...pose };
    visuals.push({ ...geometry, material: { color, roughness: 0.44, metalness: 0.09 } });
    if (solid)
      colliders.push({
        ...geometry,
        material: { friction: 0.12, restitution: 0 },
        kinematic: !!move,
      });
    if (move) motion.push((t) => ({ id, ...move(t) }));
  }
  return { part, visuals, colliders, step: (t: number) => motion.map((sample) => sample(t)) };
}

export function whirligig({ part }: ReturnType<typeof mechanism>) {
  for (let i = 0; i < 3; i++) {
    const x = i === 1 ? 0.075 : -0.075,
      z = 0.49 + i * 0.45;
    const center: Vector3 = [x, 0.027, z];
    for (const offset of [0, Math.PI / 2]) {
      part(box(0.294, 0.04, 0.018), offset ? coral : gold, center, turn(), (t) => ({
        position: center,
        rotation: turn(offset + (i === 1 ? -1 : 1) * t * 4.2 + i),
      }));
    }
    part({ kind: "cylinder", radius: 0.036, halfHeight: 0.035 }, ink, [x, 0.035, z]);
    part({ kind: "cylinder", radius: 0.019, halfHeight: 0.004 }, paper, [x, 0.074, z]);
  }
}

export function wreckingBells({ part }: ReturnType<typeof mechanism>, width: number) {
  const length = 0.24;
  const radius = 0.056;
  const height = length + radius + 0.002;
  for (let row = 0; row < 4; row++) {
    const z = 0.405 + row * 0.345;
    for (const side of [-1, 1]) {
      const pivot = side * (width / 2 - 0.145);
      const swing =
        (distance: number): Motion =>
        (t) => {
          const angle = 0.34 * Math.sin((5 + row * 0.45) * t + row * 1.7 + side * 0.6);
          return {
            position: [pivot + distance * Math.sin(angle), height - distance * Math.cos(angle), z],
            rotation: turn(0, 0, angle),
          };
        };
      part({ kind: "ball", radius }, side > 0 ? coral : gold, [pivot, 0, z], turn(), swing(length));
      part(box(0.009, length, 0.009), ink, [pivot, 0, z], turn(), swing(length / 2));
    }
    part(box(width + 0.01, 0.014, 0.015), ink, [0, height, z]);
    for (const x of [-width / 2, width / 2])
      part(box(0.012, height, 0.015), teal, [x, height / 2, z]);
  }
}

export function undertow({ part }: ReturnType<typeof mechanism>) {
  for (let row = 0; row < 7; row++)
    for (let col = 0; col < 4; col++) {
      const x = (col - 1.5) * 0.125 + (row % 2 ? -0.025 : 0.025),
        z = 0.4 + row * 0.175;
      part(
        { kind: "cylinder", radius: 0.038, halfHeight: 0.047 },
        [teal, gold, coral][(row + col) % 3],
        [x, 0, z],
        turn(),
        (t) => ({
          position: [x, -0.016 + 0.039 * Math.sin(6 * t + row * 1.2 - col * 1.55), z],
          rotation: turn(),
        }),
      );
    }
}
