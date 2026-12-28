import type RAPIER from "@dimforge/rapier3d-compat";
import { rideStep } from "../modules/rides";
import { rideAnchor, raceRides } from "./movingModules";
import type { Course } from "./types";

export function activeRides(course: Course) {
  return course.modules.flatMap(({ moduleId, spec, slotIndex }) => {
    if (!spec.colliders.length) return [];
    const name = raceRides.find(([id]) => id === moduleId)?.[1];
    if (name !== "Tornado" && name !== "Ferryman" && name !== "Black Ice") return [];
    return [{ name, slotIndex, anchor: rideAnchor(spec) }];
  });
}
export function rideMotion(course: Course, marbles: RAPIER.RigidBody[]) {
  const steps = activeRides(course).map(({ name, anchor }) => rideStep(name, marbles, anchor));
  return (seconds: number) => {
    for (const step of steps) step(seconds);
  };
}
