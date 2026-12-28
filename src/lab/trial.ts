import { rideStep } from "../modules/rides";
import { spawn, cord, fields } from "./dynamics";
import { buildCradles } from "../validator/cradles";
import RAPIER from "@dimforge/rapier3d-compat";
import { buildWorld } from "../validator/buildWorld";
import { applyStep } from "../validator/applyStep";
import { createSeededRandom, shuffleStartSlots } from "../race/random";
import { SCALE } from "../race/scale";
import { COUNT, LENGTH, type Prototype } from "./prototypes";
import { KINEMATIC_FIXED_STEP_SECONDS as dt } from "../modules/kinematics";

import { PITCH } from "../modules/mechanisms";
export { PITCH } from "../modules/mechanisms";

function staggeredEntries(seed: number) {
  const random = createSeededRandom(seed);
  const slots = shuffleStartSlots(COUNT, random);
  let tick = 0;
  const times = slots.map((_, i) => {
    if (i > 0)
      tick +=
        i === 1 || i === 4 || i === 6 || i === 10
          ? 18 + Math.floor(random() * 19)
          : 4 + Math.floor(random() * 4);
    return tick;
  });
  return slots.map((slot) => ({
    tick: times[slot],
    x: (random() - 0.5) * 0.43,
    lateral: (random() - 0.5) * 0.44,
    speed: 0.72 + random() * 0.95,
  }));
}

export function createTrial(prototype: Prototype, arrivalSeed?: number, solo = false) {
  const arrivals = arrivalSeed === undefined ? undefined : staggeredEntries(arrivalSeed);
  if (arrivals && solo) {
    arrivals.sort((a, b) => a.tick - b.tick);
    arrivals.length = 1;
  }
  const { world, kinematicBodies } = buildWorld([prototype.spec]);
  world.gravity = { x: 0, y: -9.81 * Math.cos(PITCH), z: 9.81 * Math.sin(PITCH) };
  world.timestep = dt;
  world.integrationParameters.maxCcdSubsteps = 6;
  const marbles = Array.from({ length: solo ? 1 : COUNT }, (_, id) => {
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
    const entry = arrivals?.[id];
    if (entry) {
      body.setTranslation({ x: entry.x, y: SCALE.marbleRadius, z: 0.05 }, true);
      body.setLinvel({ x: entry.lateral, y: 0, z: entry.speed }, true);
      body.setAngvel(
        { x: entry.speed / SCALE.marbleRadius, y: 0, z: -entry.lateral / SCALE.marbleRadius },
        true,
      );
      body.setEnabled(entry.tick === 0);
    }
    return body;
  });
  const ride = prototype.ride ? rideStep(prototype.ride, marbles) : undefined;
  const bobs = buildCradles(world, [prototype.spec], 1);
  const props = prototype.props.map((prop) => spawn(world, prop));
  const ages = props.map(() => 0);
  const first = prototype.props[0];
  const stretch = first?.kind === "bead" ? cord(props, first.position[2]) : undefined;
  const surface = fields(prototype.zones, marbles);
  const entries: number[] = [];
  const lastZ: number[] = [];
  const crossings: { id: number; fraction: number }[] = [];
  const gains: number[] = [];
  let tick = 0;
  const order: number[] = [];
  return {
    world,
    bobs,
    props,
    ages,
    gains,
    spent: surface.spent,
    movingBodies: [...bobs, ...props],
    marbles,
    order,
    advance() {
      arrivals?.forEach(({ tick: release }, id) => {
        if (release === tick && tick > 0) marbles[id].setEnabled(true);
      });
      applyStep(prototype.step(++tick * dt), kinematicBodies);
      if (first?.kind === "brick")
        props.forEach((body, i) => {
          if (!body.isEnabled()) return;
          if (ages[i] || Math.abs(body.translation().z - prototype.props[i].position[2]) > 0.012) {
            ages[i] += dt;
            if (ages[i] > 0.32) body.setEnabled(false);
          }
        });
      stretch?.();
      surface.step();
      ride?.(tick * dt);
      if (stretch && !props[0].isEnabled()) ages[0] += dt;
      world.step();
      crossings.length = 0;
      marbles.forEach((body, id) => {
        if (!body.isEnabled()) return;
        const { x, y, z } = body.translation();
        if (z >= 0.225) entries[id] ??= tick;
        if (z >= LENGTH && Math.abs(x) < 0.27 && y > 0 && !order.includes(id)) {
          const from = lastZ[id] ?? z;
          crossings.push({ id, fraction: from < LENGTH ? (LENGTH - from) / (z - from) : 0 });
        }
        lastZ[id] = z;
      });
      crossings.sort((a, b) => a.fraction - b.fraction);
      for (const { id } of crossings) {
        gains[id] = entries.filter((t) => t < entries[id]).length - order.length;
        order.push(id);
      }
    },
  };
}
