import type RAPIER from "@dimforge/rapier3d-compat";
import { rideMotion } from "../course/rideMotion";
import { stepCourse } from "../course/stepCourse";
import type { Course } from "../course/types";
import type { Spec } from "../modules/types";
import { KINEMATIC_FIXED_STEP_SECONDS as dt } from "../modules/kinematics";
import { applyStep } from "./applyStep";

export function courseMotion(
  course: Course,
  marbles: RAPIER.RigidBody[],
  bodies: ReadonlyMap<string, RAPIER.RigidBody>,
) {
  const rides = rideMotion(course, marbles);
  const positions = marbles.map((body) => body.translation());
  const groups = [...course.modules, ...course.connectors].flatMap(({ spec }) => {
    const parts = spec.colliders.flatMap((c) => (c.kinematic ? [bodies.get(c.id)!] : []));
    return parts.length ? [{ spec, parts, active: true }] : [];
  });
  const waking = new Set<Spec>();
  function near({
    footprint: {
      bounds: { min, max },
    },
  }: Spec) {
    const margin = 0.55;
    for (const { x, y, z } of positions) {
      if (
        x >= min[0] - margin &&
        x <= max[0] + margin &&
        y >= min[1] - margin &&
        y <= max[1] + margin &&
        z >= min[2] - margin &&
        z <= max[2] + margin
      )
        return true;
    }
    return false;
  }
  return (seconds: number) => {
    for (let i = 0; i < marbles.length; i++) positions[i] = marbles[i].translation();
    waking.clear();
    for (const group of groups) {
      const active = near(group.spec);
      if (active === group.active) continue;
      group.active = active;
      for (const body of group.parts) body.setEnabled(active);
      if (active) waking.add(group.spec);
    }
    // Rapier derives contact velocity from the previous pose, including the first tick after waking.
    if (waking.size)
      for (const pose of stepCourse(course, seconds - dt, (spec) => waking.has(spec))) {
        const body = bodies.get(pose.id);
        if (!body) continue;
        if (pose.position) {
          const [x, y, z] = pose.position;
          body.setTranslation({ x, y, z }, true);
        }
        if (pose.rotation) {
          const [x, y, z, w] = pose.rotation;
          body.setRotation({ x, y, z, w }, true);
        }
      }
    applyStep(
      stepCourse(course, seconds, (spec) => spec === course.start || near(spec)),
      bodies,
    );
    rides(seconds, near);
  };
}
