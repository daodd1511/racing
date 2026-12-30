import { Quaternion, Vector3 } from "three";
import type { ModuleAnchor } from "./kinematics";
import { box, turn, coral, gold, teal, ink, type mechanism } from "./mechanisms";
import type RAPIER from "@dimforge/rapier3d-compat";
import { KINEMATIC_FIXED_STEP_SECONDS as dt } from "./kinematics";

type Deck = ReturnType<typeof mechanism>;
const tau = 2 * Math.PI;
export type Ride =
  | "Escapement"
  | "Avalanche"
  | "Trapdoor"
  | "Tornado"
  | "Catapult"
  | "Earthquake"
  | "Ferryman"
  | "Black Ice";

export function ferry(t: number, lane: number) {
  const phase = (t + lane * 0.61) % 1.4;
  const u = Math.min(1, Math.max(0, (phase - 0.32) / 0.55));
  const progress = u * u * (3 - 2 * u);
  const back = Math.max(0, (phase - 1.02) / 0.38);
  return { phase, z: 0.65 + 0.56 * (progress - back) };
}
export function eye(t: number) {
  return { x: 0.115 * Math.sin(t * 3.9), z: 0.87 + 0.095 * Math.cos(t * 4.6) };
}
export const sweetSpot = (t: number) => 0.2 * Math.sin(t * 5);
export function floor(deck: Deck, ride?: Ride, width = 0.54) {
  const { part } = deck;
  const slab = (start: number, end: number, y = 0, color = "#91b4c4") => {
    part(box(0.54, 0.045, end - start), color, [0, y - 0.0225, (start + end) / 2]);
    part(
      box(0.58, 0.042, end - start),
      ink,
      [0, y - 0.066, (start + end) / 2],
      turn(),
      undefined,
      false,
    );
  };
  if (ride === "Trapdoor") {
    slab(0, 0.52);
    slab(0.52, 1.16, -0.059, teal);
    part(
      box(0.54, 0.025, Math.hypot(0.38, 0.059)),
      gold,
      [0, -0.042, 1.35],
      turn(0, -Math.atan2(0.059, 0.38)),
    );
    slab(1.54, 1.8);
    for (const s of [-1, 1])
      part(box(0.018, 0.14, 1.28), ink, [(width / 2 + 0.009) * s, -0.021, 1.02]);
    for (let i = -1; i <= 1; i++) {
      part(box(0.179, 0.085, 0.58), i ? coral : gold, [0, 0, 0], turn(), (t) => ({
        position: [
          0.18 * i,
          -0.0425 - 0.0295 * (1 + Math.tanh(2.2 * Math.sin(5.2 * t + i * 2))),
          0.81,
        ],
        rotation: turn(),
      }));
    }
  } else if (ride === "Ferryman") {
    slab(0, 0.54);
    slab(1.32, 1.8);
    part(box(0.54, 0.04, 0.78), "#154a7b", [0, -0.102, 0.93], turn(), undefined, false);
    part(box(0.54, 0.12, 0.012), gold, [0, 0.06, 0.533]);
    part(box(0.012, 0.058, 0.92), ink, [0, 0.01, 0.91]);
    for (const side of [-1, 1])
      part(box(0.012, 0.014, 0.78), teal, [side * 0.14, -0.042, 0.93], turn(), undefined, false);
  } else slab(0, 1.8);
}

function guidedEntry(ride: Ride) {
  return (
    ride === "Avalanche" || ride === "Black Ice" || ride === "Trapdoor" || ride === "Escapement"
  );
}

export function rig(deck: Deck, ride: Ride) {
  const { part } = deck;
  const paint = (z: number, length: number, color: string) =>
    part(box(0.53, 0.001, length), color, [0, 0.0002, z], turn(), undefined, false);
  if (guidedEntry(ride)) {
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        part(
          box(0.112, 0.001, 0.017),
          i === 2 ? gold : ink,
          [side * 0.187, 0.0004, 0.085 + i * 0.075],
          turn(side * 0.46),
          undefined,
          false,
        );
      }
  }
  switch (ride) {
    case "Escapement":
      for (const [z, rate] of [
        [0.62, 3.5],
        [1.23, 2.95],
      ]) {
        paint(z, 0.26, ink);
        for (let i = 0; i < 4; i++)
          part(
            { kind: "cylinder", radius: 0.015, halfHeight: 0.266 },
            i % 2 ? gold : coral,
            [0, 0, 0],
            turn(),
            (t) => {
              const a = rate * t + (i * tau) / 4;
              return {
                position: [0, 0.105 - 0.091 * Math.cos(a), z + 0.091 * Math.sin(a)],
                rotation: turn(0, 0, Math.PI / 2),
              };
            },
          );
        for (const s of [-1, 1])
          part(
            { kind: "cylinder", radius: 0.107, halfHeight: 0.009 },
            teal,
            [s * 0.28, 0.105, z],
            turn(0, 0, Math.PI / 2),
          );
      }
      break;
    case "Avalanche":
      for (let row = 0; row < 8; row++) {
        const z = 0.353 + row * 0.162;
        paint(z, 0.108, row % 2 ? "#647489" : "#586176");
        part(
          { kind: "ball", radius: 0.049 },
          row % 2 ? gold : "#b26a45",
          [0, 0, 0],
          turn(),
          (t) => {
            const a = t * (3.1 + 0.13 * row) + row * 5.5;
            const x = 0.309 * Math.sin(a);
            return {
              position: [
                x,
                0.05 + 0.104 * Math.max(0, (Math.abs(x) - 0.09) / 0.219),
                z + 0.032 * Math.cos(a),
              ],
              rotation: turn(0, 0, -x / 0.042),
            };
          },
        );
      }
      break;
    case "Earthquake":
      for (let i = 0; i < 5; i++) {
        const z = 0.44 + i * 0.226;
        part(
          box(0.535, 0.03, 0.222),
          [coral, ink, gold, teal, coral][i],
          [0, 0, 0],
          turn(),
          (t) => ({
            position: [0, -0.016, z],
            rotation: turn(0, 0, 0.072 * Math.sin(8 * t + i * 1.45)),
          }),
        );
      }
      break;
    case "Catapult":
      paint(0.535, 0.19, coral);
      for (let j = 0; j < 5; j++) paint(0.757 + j * 0.046, 0.023, ink);
      break;
    case "Tornado":
      paint(0.87, 0.97, "#473478");
      break;
    case "Black Ice":
      paint(0.9, 1.24, "#508bb5");
      for (const z of [0.61, 1.19])
        part(
          { kind: "cylinder", radius: 0.265, halfHeight: 0.001 },
          "#99e8ff",
          [0, 0.0004, z],
          turn(),
          undefined,
          false,
        );
      break;
  }
}

export function rideStep(ride: Ride, marbles: RAPIER.RigidBody[], anchor?: ModuleAnchor) {
  const origin = new Vector3(...(anchor?.position ?? [0, 0, 0]));
  const rotation = new Quaternion(...(anchor?.rotation ?? [0, 0, 0, 1]));
  const inverse = rotation.clone().invert();
  const p = new Vector3(),
    v = new Vector3(),
    out = new Vector3();
  const guided = guidedEntry(ride);
  const launched = new Set<number>();
  const boarded = new Map<number, { lane: number; offset: number; column: number }>();
  const spin = new Map<number, number>();
  return (t: number) => {
    marbles.forEach((body, id) => {
      if (!body.isEnabled()) return;
      p.copy(body.translation()).sub(origin).applyQuaternion(inverse);
      if (Math.abs(p.x) > 0.28 || p.y < -0.08 || p.y > 0.24) return;
      const { x, z } = p;
      if (z < 0.035 || z > 1.6) return;
      v.copy(body.linvel()).applyQuaternion(inverse);
      function push(ax: number, az: number) {
        const k = body.mass() * dt;
        body.applyImpulse(out.set(ax * k, 0, az * k).applyQuaternion(rotation), true);
      }
      if (guided && z < 0.418 && p.y < 0.065) {
        const strength = Math.sin((Math.PI * (z - 0.035)) / 0.383);
        const limit = ride === "Black Ice" ? 0.95 : 1.05;
        push((-46 * x - 5 * v.x) * strength, -14 * Math.max(0, v.z - limit) * strength);
      }
      if (ride === "Catapult") {
        if (z >= 0.49 && !launched.has(id)) {
          launched.add(id);
          const hit = Math.max(0, 1 - Math.abs(x - sweetSpot(t)) / 0.32);
          body.setLinvel(
            { x: v.x * 0.24, y: 0.83 + hit * 0.98, z: 0.94 + v.z * 0.38 + hit * 0.45 },
            true,
          );
        } else if (z > 0.74 && z < 0.96 && p.y < 0.027) push(0, -6 * v.z);
      }
      if (ride === "Black Ice") {
        for (const s of [-1, 1]) {
          const dz = z - (0.9 + s * 0.29);
          if (Math.abs(dz) < 0.29) {
            const omega = s * (5 + 3 * Math.sin(t * 5));
            const drift = 1.5 - 0.15 * Math.abs(omega);
            push(7 * (omega * dz - v.x) - 19 * x, -4 * omega * x - 10 * Math.max(0, v.z - drift));
          }
        }
      }
      if (ride === "Tornado" && z > 0.39 && z < 1.36) {
        const center = eye(t);
        const dx = x - center.x,
          dz = z - center.z;
        const age = (spin.get(id) ?? 0) + dt;
        spin.set(id, age);
        if (age < 0.65) push(-32 * dx + 8 * dz - 2 * v.x, -28 * dz - 8 * dx - 3 * v.z);
        else if (age < 0.89) push(-3 * v.x, 6);
      }
      if (ride === "Ferryman" && z > 0.44 && z < 1.33 && !launched.has(id)) {
        const lane = boarded.get(id)?.lane ?? (x < 0 ? 0 : 1);
        const boat = ferry(t, lane);
        let seat = boarded.get(id);
        if (!seat && boat.phase < 0.31 && z > 0.476) {
          const count = [...boarded.values()].filter((b) => b.lane === lane).length;
          seat = {
            lane,
            offset: 0.069 - 0.045 * (count % 4),
            column: [0, -1, 1, -1.65][Math.floor(count / 4)],
          };
          boarded.set(id, seat);
          body.collider(0).setSensor(true);
        }
        if (seat) {
          const target = Math.min(p.z + 0.026, boat.z + seat.offset);
          const center = (lane ? 0.137 : -0.137) + seat.column * 0.056;
          body.setTranslation(
            out
              .set(center + (x - center) * 0.93, 0.017, target)
              .applyQuaternion(rotation)
              .add(origin),
            true,
          );
          body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          if (boat.phase >= 0.87) {
            body.collider(0).setSensor(false);
            boarded.delete(id);
            body.setLinvel(out.set(0, 0.84, 1.86).applyQuaternion(rotation), true);
            launched.add(id);
          }
        }
      }
    });
  };
}
