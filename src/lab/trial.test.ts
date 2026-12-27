import { createSeededRandom, shuffleStartSlots } from "../race/random";
import { roadmap } from "./roadmap";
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

it("sends marbles across the center before the Final Crossing splits again", () => {
  const run = createTrial(prototypes.find((p) => p.name === "The Final Crossing")!.build());
  const crossed = new Set<number>();
  const starts = run.marbles.map((m) => m.translation().x);
  try {
    for (let tick = 0; tick < 240; tick++) {
      run.advance();
      run.marbles.forEach((m, i) => {
        const { x, z } = m.translation();
        if (z > 1.05 && z < 1.15 && x * starts[i] < 0) crossed.add(i);
      });
    }
    expect(crossed.size).toBeGreaterThanOrEqual(4);
  } finally {
    run.world.free();
  }
});

it("transfers an impulse through the Newton cradle before the pack arrives", () => {
  const run = createTrial(prototypes.find((p) => p.name === "The Newton")!.build());
  try {
    const [first, , last] = run.bobs;
    const start = last.translation().x;
    first.setLinvel({ x: 0.6, y: 0, z: 0 }, true);
    for (let tick = 0; tick < 10; tick++) run.advance();
    expect(last.translation().x - start).toBeGreaterThan(0.02);
  } finally {
    run.world.free();
  }
});

it.each(prototypes.filter(({ name }) => roadmap.some((entry) => entry.name === name)))(
  "keeps varied starts on the deck through $name",
  ({ build }) => {
    for (const size of [1, 2, 6, 12]) {
      for (let seed = 1; seed <= 12; seed++) {
        const random = createSeededRandom(seed);
        const run = createTrial(build());
        try {
          const slots = shuffleStartSlots(COUNT, random);
          for (const body of run.marbles.splice(size)) run.world.removeRigidBody(body);
          run.marbles.forEach((body, i) => {
            const slot = slots[i];
            body.setTranslation(
              {
                x: ((slot % 6) - 2.5) * 0.079 + (random() - 0.5) * 0.03,
                y: 0.019,
                z: (slot < 6 ? 0.145 : 0.063) + (random() - 0.5) * 0.025,
              },
              true,
            );
            body.setLinvel({ x: (random() - 0.5) * 0.2, y: 0, z: 0.25 + random() * 0.2 }, true);
          });
          for (let tick = 0; tick < 420 && run.order.length < size; tick++) run.advance();
          expect(run.order, `size ${size}, seed ${seed}`).toHaveLength(size);
        } finally {
          run.world.free();
        }
      }
    }
  },
);
