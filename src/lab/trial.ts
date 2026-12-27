import { buildCradles } from "../validator/cradles";
import RAPIER from "@dimforge/rapier3d-compat";
import { buildWorld } from "../validator/buildWorld";
import { applyStep } from "../validator/applyStep";
import { SCALE } from "../race/scale";
import { COUNT, LENGTH, type Prototype } from "./prototypes";
import { KINEMATIC_FIXED_STEP_SECONDS as dt } from "../modules/kinematics";

import { PITCH } from "../modules/mechanisms";
export { PITCH } from "../modules/mechanisms";

export function createTrial(prototype: Prototype) {
  const { world, kinematicBodies } = buildWorld([prototype.spec]);
  world.gravity = { x: 0, y: -9.81 * Math.cos(PITCH), z: 9.81 * Math.sin(PITCH) };
  world.timestep = dt;
  world.integrationParameters.maxCcdSubsteps = 6;
  const marbles = Array.from({ length: COUNT }, (_, id) => {
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(((id % 6) - 2.5) * 0.079, 0.019, id < 6 ? 0.145 : 0.063)
        .setLinvel(0, 0, 0.35)
        .setCcdEnabled(true)
        .setLinearDamping(SCALE.linearDamping)
        .setAngularDamping(SCALE.angularDamping),
    );
    world.createCollider(
      RAPIER.ColliderDesc.ball(SCALE.marbleRadius)
        .setFriction(SCALE.defaultFriction)
        .setRestitution(SCALE.defaultRestitution),
      body,
    );
    return body;
  });
  const bobs = buildCradles(world, [prototype.spec], 1);
  let tick = 0;
  const order: number[] = [];
  return {
    world,
    bobs,
    marbles,
    order,
    advance() {
      applyStep(prototype.step(++tick * dt), kinematicBodies);
      world.step();
      marbles.forEach((body, id) => {
        const { x, y, z } = body.translation();
        if (z >= LENGTH && Math.abs(x) < 0.27 && y > 0 && !order.includes(id)) order.push(id);
      });
    },
  };
}
