import RAPIER from "@dimforge/rapier3d-compat";
import { beforeAll, expect, it } from "vitest";
import { authoredModule } from "../assets/authoredRegistry";
import { courseParamValues } from "../course/courseModules";
import { SCALE } from "../race/scale";
import { buildWorld } from "../validator/buildWorld";

beforeAll(async () => {
  await RAPIER.init();
});

it.each([
  ["whoops", "whoops-plate-"],
  ["staircase", "tread-floor-"],
])("lands on successive %s surfaces at race speed", (id, floorPrefix) => {
  const module = authoredModule(id);
  const spec = module.buildSpec(courseParamValues(module));
  const { world, colliders } = buildWorld([spec]);
  try {
    const marble = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(0, SCALE.marbleRadius + 0.005, 0)
        .setLinvel(0, 0, 3)
        .setLinearDamping(SCALE.linearDamping)
        .setAngularDamping(SCALE.angularDamping)
        .setCcdEnabled(true),
    );
    const ball = world.createCollider(
      RAPIER.ColliderDesc.ball(SCALE.marbleRadius)
        .setFriction(SCALE.defaultFriction)
        .setRestitution(SCALE.defaultRestitution),
      marble,
    );
    const floors = [...colliders].filter(([name]) => name.startsWith(floorPrefix));
    const touched = new Set<string>();
    for (
      let tick = 0;
      tick < 240 && marble.translation().z < spec.footprint.exit.position[2];
      tick++
    ) {
      world.step();
      for (const [name, floor] of floors) {
        world.contactPair(ball, floor, (manifold) => {
          if (manifold.numSolverContacts() > 0) touched.add(name);
        });
      }
    }
    expect(marble.translation().z).toBeGreaterThanOrEqual(spec.footprint.exit.position[2]);
    expect(floors.length).toBeGreaterThanOrEqual(6);
    expect(touched.size / floors.length).toBeGreaterThanOrEqual(0.8);
  } finally {
    world.free();
  }
});
