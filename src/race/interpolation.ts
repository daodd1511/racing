import { MathUtils, Quaternion, type Vector3 } from "three";
import type { MarbleTransform, RaceFrameRef } from "./liveTypes";

// Physics runs at -2. Drei projects the name labels at priority 0.
export const PRESENTATION_PRIORITY = -1;

const rotationScratch = new Quaternion();

export function sampleMarble(
  frame: RaceFrameRef,
  current: MarbleTransform,
  position: Vector3,
  rotation?: Quaternion,
): void {
  const blend = frame.interpolation;
  const previous = blend?.previous.marbleTransforms[current.marbleIndex];
  if (!blend || !previous || blend.recovered.includes(current.marbleIndex)) {
    position.set(...current.position);
    rotation?.set(...current.rotation).normalize();
    return;
  }
  const [x, y, z] = previous.position;
  position.set(
    MathUtils.lerp(x, current.position[0], blend.alpha),
    MathUtils.lerp(y, current.position[1], blend.alpha),
    MathUtils.lerp(z, current.position[2], blend.alpha),
  );
  rotation
    ?.set(...current.rotation)
    .normalize()
    .slerp(rotationScratch.set(...previous.rotation).normalize(), 1 - blend.alpha);
}
