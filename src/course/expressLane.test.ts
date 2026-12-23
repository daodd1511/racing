import RAPIER from "@dimforge/rapier3d-compat";
import { beforeAll, describe, expect, it } from "vitest";

import { ALL_MODULES } from "../modules/registry";
import type { Shape, Spec } from "../modules/types";
import { SCALE } from "../race/scale";
import { buildWorld } from "../validator/buildWorld";
import { withExpressLane } from "./expressLane";

const bowl = ALL_MODULES.find(({ id }) => id === "spillway-bowl")!.buildSpec({});
const OPENING_CENTER = { x: 0.01, z: 1.3 };

function triangleCount(shape: Shape): number {
  return shape.kind === "trimesh" ? shape.indices.length / 3 : 0;
}

/** Seconds a marble released above the opening takes to leave the bowl. */
function secondsToExit(spec: Spec): number {
  const { world } = buildWorld([spec]);
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(OPENING_CENTER.x, -0.1, OPENING_CENTER.z)
      .setCcdEnabled(true),
  );
  world.createCollider(RAPIER.ColliderDesc.ball(SCALE.marbleRadius), body);
  try {
    for (let step = 1; step <= 60 * 30; step++) {
      world.step();
      if (body.translation().z > spec.footprint.exit.position[2]) return step / 60;
    }
    return Infinity;
  } finally {
    world.free();
  }
}

beforeAll(async () => {
  await RAPIER.init();
});

describe("withExpressLane", () => {
  it("draws exactly the surface that marbles collide with", () => {
    const spec = withExpressLane(bowl);
    const basin = spec.colliders.find(({ id }) => id === "basin")!;
    const drawn = spec.visuals.filter(({ id }) => id === "basin" || id === "express-lane-collar");

    expect(triangleCount(basin.shape)).toBeLessThan(
      triangleCount(bowl.colliders.find(({ id }) => id === "basin")!.shape),
    );
    expect(drawn).toHaveLength(2);
    expect(drawn.every(({ shape }) => triangleCount(shape) > 0)).toBe(true);
    expect(drawn.reduce((sum, { shape }) => sum + triangleCount(shape), 0)).toBe(
      triangleCount(basin.shape),
    );
  });

  it("lets a marble over the opening leave before one in a closed bowl", () => {
    const open = secondsToExit(withExpressLane(bowl));
    expect(open).toBeLessThan(3);
    expect(open).toBeLessThan(secondsToExit(bowl));
  });

  it("rejects a Module without a basin", () => {
    expect(() => withExpressLane({ ...bowl, visuals: [] })).toThrow("Spillway bowl");
  });
});
