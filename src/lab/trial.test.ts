import { SCALE } from "../race/scale";
import { experiments } from "./experiments";
import { createSeededRandom, shuffleStartSlots } from "../race/random";
import { roadmap } from "./roadmap";
import RAPIER from "@dimforge/rapier3d-compat";
import { beforeAll, expect, it } from "vitest";
import { solo } from "./solo";
import { prototypes, COUNT, emptyTrack, type Prototype } from "./prototypes";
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

it.each(
  prototypes.filter(({ name }) =>
    [...experiments, ...roadmap].some((entry) => entry.name === name),
  ),
)("keeps varied starts on the deck through $name", ({ build }) => {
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
});

it.each(["Breakaway", "Snapback", "Convoy"])("lets the pack move the load in %s", (name) => {
  const prototype = prototypes.find((p) => p.name === name)!.build();
  const run = createTrial(prototype);
  try {
    const travel = () =>
      Math.max(
        ...run.props.map((body, i) => body.translation().z - prototype.props[i].position[2]),
      );
    for (let i = 0; i < 10; i++) run.advance();
    expect(travel()).toBeLessThan(0.005);
    let peak = 0;
    for (let i = 0; i < 180; i++) {
      run.advance();
      peak = Math.max(peak, travel());
    }
    expect(peak).toBeGreaterThan(0.04);
    if (name === "Snapback") expect(run.props.every((body) => !body.isEnabled())).toBe(true);
  } finally {
    run.world.free();
  }
});

it.each(experiments)("gives a trailing marble a pass in $name", ({ name }) => {
  const run = createTrial(prototypes.find((p) => p.name === name)!.build());
  try {
    for (let i = 0; i < 420 && run.order.length < COUNT; i++) run.advance();
    expect(Math.max(...run.gains.slice(6))).toBeGreaterThan(0);
    expect(Math.max(...run.gains.slice(0, 6))).toBeLessThanOrEqual(0);
  } finally {
    run.world.free();
  }
});

it.each(experiments.filter((p) => p.midRace))(
  "changes the order with staggered arrivals in $name",
  ({ name }) => {
    const prototype = prototypes.find((p) => p.name === name)!.build();
    let changed = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const orders = [prototype, { ...prototype, zones: [] }].map((deck) => {
        const run = createTrial(deck, seed);
        try {
          expect(run.marbles.filter((body) => body.isEnabled())).toHaveLength(1);
          for (let tick = 0; tick < 420 && run.order.length < COUNT; tick++) run.advance();
          expect(run.order, `seed ${seed}`).toHaveLength(COUNT);
          return run.order;
        } finally {
          run.world.free();
        }
      });
      if (orders[0].some((id, i) => id !== orders[1][i])) changed++;
    }
    expect(changed).toBeGreaterThanOrEqual(12);
  },
  15000,
);

function soloPath(deck: Prototype, seed: number) {
  const run = createTrial(deck, seed, true);
  try {
    const path = [];
    while (!run.order.length && path.length < 420) {
      run.advance();
      path.push(run.marbles[0].translation());
    }
    expect(run.order, `solo seed ${seed}`).toEqual([0]);
    return path;
  } finally {
    run.world.free();
  }
}

it.each(solo)(
  "affects a lone marble and clears staggered traffic in $name",
  ({ name }) => {
    const prototype = prototypes.find((p) => p.name === name)!.build();
    let changed = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const control = soloPath(emptyTrack(), seed);
      const path = soloPath(prototype, seed);
      const deflected = control.some(
        (p, i) => path[i] && Math.hypot(path[i].x - p.x, path[i].y - p.y) > 0.032,
      );
      if (deflected || Math.abs(path.length - control.length) >= 4) changed++;
      const run = createTrial(prototype, seed);
      try {
        for (let tick = 0; tick < 420 && run.order.length < COUNT; tick++) run.advance();
        expect(run.order, `staggered seed ${seed}`).toHaveLength(COUNT);
      } finally {
        run.world.free();
      }
    }
    expect(changed).toBeGreaterThanOrEqual(18);
  },
  15000,
);

it.each(["Avalanche", "Black Ice", "Trapdoor", "Escapement"])(
  "draws fast marbles off either rail in %s",
  (name) => {
    const prototype = prototypes.find((p) => p.name === name)!.build();
    for (const x of [-0.23, 0.23]) {
      const run = createTrial(prototype, 1, true);
      try {
        const body = run.marbles[0];
        body.setTranslation({ x, y: SCALE.marbleRadius, z: 0.05 }, true);
        body.setLinvel({ x: 0, y: 0, z: 2.6 }, true);
        body.setAngvel({ x: 2.6 / SCALE.marbleRadius, y: 0, z: 0 }, true);
        let inside = false;
        let ticks = 0;
        while (ticks < 420 && !run.order.length) {
          run.advance();
          ticks++;
          const p = body.translation();
          if (p.z < 0.75 && Math.abs(p.x) < 0.17) inside = true;
        }
        expect(inside).toBe(true);
        expect(ticks).toBeGreaterThan(48);
        expect(run.order).toEqual([0]);
      } finally {
        run.world.free();
      }
    }
  },
);
