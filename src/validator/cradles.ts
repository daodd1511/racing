import RAPIER from "@dimforge/rapier3d-compat";
import { Quaternion } from "three";
import type { Spec } from "../modules/types";
import { bobRadius, stringLength, cradleFrames } from "../modules/raceObstacles";

export function buildCradles(world: RAPIER.World, specs: readonly Spec[], marbleDensity: number) {
  return cradleFrames(specs).flatMap(({ beam, bobs }) => {
    const rotation = new Quaternion(...beam.rotation);

    const support = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(...beam.position)
        .setRotation(rotation),
    );
    return bobs.map(({ offset, position }) => {
      const bob = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(...position)
          .setRotation(rotation)
          .setAngularDamping(0.2)
          .setCcdEnabled(true),
      );
      world.createCollider(
        RAPIER.ColliderDesc.ball(bobRadius)
          .setDensity(0.085 * marbleDensity)
          .setRestitution(0.92)
          .setFriction(0.04),
        bob,
      );
      world.createImpulseJoint(
        RAPIER.JointData.revolute(
          { x: offset, y: 0, z: 0 },
          { x: 0, y: stringLength, z: 0 },
          { x: 0, y: 0, z: 1 },
        ),
        support,
        bob,
        true,
      );
      return bob;
    });
  });
}
