import { MathUtils, Quaternion, type Vector3 } from "three";
import type { BodyTransform, MarbleTransform, RaceFrameRef } from "./liveTypes";

// Physics runs at -2. The overlay projects names at priority 0.
export const PRESENTATION_PRIORITY = -1;

const rotationScratch = new Quaternion();

export function sampleMarble(
  frame: RaceFrameRef,
  current: MarbleTransform,
  position: Vector3,
  rotation?: Quaternion,
): void {
  const blend = frame.interpolation;
  const previous = blend?.recovered.includes(current.marbleIndex)
    ? undefined
    : blend?.previous.marbleTransforms[current.marbleIndex];
  sampleBody(current, previous, blend?.alpha ?? 1, position, rotation);
}

export function sampleBody(
  current: BodyTransform,
  previous: BodyTransform | undefined,
  alpha: number,
  position: Vector3,
  rotation?: Quaternion,
): void {
  if (!previous) {
    position.set(...current.position);
    rotation?.set(...current.rotation).normalize();
    return;
  }
  const [x, y, z] = previous.position;
  position.set(
    MathUtils.lerp(x, current.position[0], alpha),
    MathUtils.lerp(y, current.position[1], alpha),
    MathUtils.lerp(z, current.position[2], alpha),
  );
  rotation
    ?.set(...current.rotation)
    .normalize()
    .slerp(rotationScratch.set(...previous.rotation).normalize(), 1 - alpha);
}
