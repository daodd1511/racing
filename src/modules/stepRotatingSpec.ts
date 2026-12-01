import { Quaternion as ThreeQuaternion, Vector3 as ThreeVector3 } from "three";
import type { Spec, KinematicTransform } from "./types";
import type { Quaternion, Vector3 } from "../race/types";

function vector(value: ThreeVector3): Vector3 {
  return [value.x, value.y, value.z];
}

function quaternion(value: ThreeQuaternion): Quaternion {
  return [value.x, value.y, value.z, value.w];
}

export function stepRotatingSpec(spec: Spec, tSeconds: number): readonly KinematicTransform[] {
  return spec.colliders.flatMap((collider) => {
    const motion = collider.motion;
    if (!collider.kinematic || motion?.kind !== "rotation") return [];
    const delta = new ThreeQuaternion().setFromAxisAngle(
      new ThreeVector3(...motion.axis),
      motion.angularVelocity * tSeconds,
    );
    const pivot = new ThreeVector3(...motion.pivot);
    const position = new ThreeVector3(...collider.position)
      .sub(pivot)
      .applyQuaternion(delta)
      .add(pivot);
    const rotation = delta.multiply(new ThreeQuaternion(...collider.rotation)).normalize();
    return [{ id: collider.id, position: vector(position), rotation: quaternion(rotation) }];
  });
}
