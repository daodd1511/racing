import RAPIER from "@dimforge/rapier3d-compat";
import { beforeAll, expect, it } from "vitest";
import { prototypes, COUNT } from "./prototypes";
import { createTrial } from "./trial";

beforeAll(async () => {
  await RAPIER.init();
});

it.each(prototypes)("routes the full pack through $name", ({ build }) => {
  const run = createTrial(build());
  try {
    for (let tick = 0; tick < 420 && run.order.length < COUNT; tick++) run.advance();
    expect(new Set(run.order).size).toBe(COUNT);
  } finally {
    run.world.free();
  }
});

it("deflects most marbles through direct Wrecking Bells impacts", () => {
  const bells = prototypes.find(({ name }) => name === "Wrecking Bells")!;
  const run = createTrial(bells.build());
  const deflected = new Set<number>();
  try {
    for (let tick = 0; tick < 420 && run.order.length < COUNT; tick++) {
      const lateral = run.marbles.map((body) => body.linvel().x);
      run.advance();
      run.marbles.forEach((body, id) => {
        if (deflected.has(id) || Math.abs(body.linvel().x - lateral[id]) < 0.1) return;
        const marble = body.collider(0);
        run.world.contactPairsWith(marble, (other) => {
          if (!other.parent()?.isKinematic() || other.shapeType() !== RAPIER.ShapeType.Ball) return;
          run.world.contactPair(marble, other, (manifold) => {
            for (let i = 0; i < manifold.numContacts(); i++) {
              if (manifold.contactImpulse(i) > 0) deflected.add(id);
            }
          });
        });
      });
    }
    expect(deflected.size).toBeGreaterThanOrEqual(10);
  } finally {
    run.world.free();
  }
});
