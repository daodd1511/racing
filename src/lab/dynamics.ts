import RAPIER from "@dimforge/rapier3d-compat";
import { KINEMATIC_FIXED_STEP_SECONDS as dt } from "../modules/kinematics";
import type { Prop, Zone } from "./experiments";

export function spawn(world: RAPIER.World, { kind, size: [w, h, l], position }: Prop) {
  const desc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(...position)
    .setCcdEnabled(true);
  if (kind !== "brick")
    desc
      .setGravityScale(0)
      .enabledTranslations(false, false, true)
      .enabledRotations(kind === "drum", false, false);
  const collider =
    kind === "brick"
      ? RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2)
          .setDensity(0.065)
          .setFriction(0.55)
      : kind === "bead"
        ? RAPIER.ColliderDesc.ball(w / 2)
            .setDensity(0.25)
            .setFriction(0.02)
        : RAPIER.ColliderDesc.cylinder(w / 2, h / 2)
            .setDensity(0.023)
            .setFriction(0.42);
  if (kind === "drum")
    desc.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }).setLinearDamping(0.65);
  const body = world.createRigidBody(desc);
  world.createCollider(collider, body);
  return body;
}

export function cord(beads: RAPIER.RigidBody[], origin: number) {
  let loaded = 0;
  let broken = false;
  return () => {
    if (broken) return;
    const positions = beads.map((b) => b.translation());
    const stretch = Math.max(...positions.map((p) => p.z - origin));
    if (stretch > 0.004 || loaded) loaded += dt;
    broken = stretch > 0.105 || loaded > 0.48;
    beads.forEach((b, i) => {
      const { z } = positions[i];
      if (broken) {
        b.setEnabled(false);
        return;
      }
      const bend = (positions[i - 1]?.z ?? origin) + (positions[i + 1]?.z ?? origin) - 2 * z;
      b.applyImpulse({ x: 0, y: 0, z: b.mass() * dt * (610 * bend - 3 * b.linvel().z) }, true);
    });
  };
}

function accelerate(body: RAPIER.RigidBody, x: number, z: number) {
  const scale = body.mass() * dt;
  body.applyImpulse({ x: x * scale, y: 0, z: z * scale }, true);
}

export function fields(zones: Zone[], marbles: RAPIER.RigidBody[]) {
  const spent = zones.map(() => false);
  function step() {
    if (!zones.length) return;
    const positions = marbles.map((m) => m.translation());
    zones.forEach(({ kind, x, z, width, length, power }, index) => {
      if (spent[index]) return;
      for (let i = 0; i < marbles.length; i++) {
        const p = positions[i];
        if (p.y > 0.034 || Math.abs(p.x - x) > width / 2 || Math.abs(p.z - z) > length / 2)
          continue;
        const body = marbles[i];
        const v = body.linvel();
        if (kind === "honey" || kind === "vent") {
          spent[index] = true;
          body.setLinvel(
            kind === "vent"
              ? { x: v.x, y: power, z: v.z * 0.65 }
              : { x: v.x * 0.4, y: v.y, z: v.z * power },
            true,
          );
          break;
        }
        if (kind === "belt") accelerate(body, 0, 2.45 * (power - v.z));
        if (kind === "wind") accelerate(body, power, p.x * Math.sign(power) > 0.187 ? -4 * v.z : 0);
        if (kind === "magnet") {
          for (let j = i + 1; j < marbles.length; j++) {
            const q = positions[j];
            if (Math.abs(q.z - z) > length / 2) continue;
            const dx = q.x - p.x,
              dz = q.z - p.z;
            const distance = Math.hypot(dx, dz);
            if (distance >= 0.145 || distance === 0) continue;
            const strength = (power * (1 - distance / 0.145)) / distance;
            accelerate(body, dx * strength, dz * strength);
            accelerate(marbles[j], -dx * strength, -dz * strength);
          }
        }
      }
    });
  }
  return { spent, step };
}
