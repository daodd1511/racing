import type RAPIER from "@dimforge/rapier3d-compat";
import type { Spec } from "../modules/types";
import { rideStep } from "../modules/rides";
import { rideAnchor, raceRides } from "./movingModules";
import type { Course } from "./types";

export function activeRides(course: Course) {
  return course.modules.flatMap(({ moduleId, spec, slotIndex }) => {
    if (!spec.colliders.length) return [];
    const name = raceRides.find(([id]) => id === moduleId)?.[1];
    if (!name || name === "Earthquake") return [];
    return [{ name, spec, slotIndex, anchor: rideAnchor(spec) }];
  });
}
export function rideMotion(course: Course, marbles: RAPIER.RigidBody[]) {
  const steps = activeRides(course).map(({ name, anchor, spec }) => ({
    spec,
    step: rideStep(name, marbles, anchor),
  }));
  return (seconds: number, near: (spec: Spec) => boolean) => {
    for (const { spec, step } of steps) if (near(spec)) step(seconds);
  };
}
