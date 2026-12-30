import RAPIER from "@dimforge/rapier3d-compat";
import { beforeAll, describe, expect, it } from "vitest";
import { Vector3 as ThreeVector3 } from "three";

import { FLOOR_THICKNESS } from "../modules/geometry/channel";
import { SCALE } from "../race/scale";
import { assignStartPositions } from "../race/startAssignment";
import { applyStep } from "../validator/applyStep";
import { buildCourseWorld } from "../validator/buildCourseWorld";
import { buildWorld } from "../validator/buildWorld";
import { assembleCourse } from "./assembleCourse";
import { stepCourse } from "./stepCourse";

beforeAll(async () => {
  await RAPIER.init();
});

describe("Course collision continuity", () => {
  it("keeps travel through a fast connector consistent with the marble's velocity", () => {
    const course = assembleCourse(7);
    const { entry, exit } = course.connectors[2].spec.footprint;
    const built = buildCourseWorld(course, assignStartPositions(7, 1));
    const body = built.marbleBodies.get(0)!;
    const start = new ThreeVector3(...entry.position);
    const forward = new ThreeVector3(...entry.tangent);
    const end = new ThreeVector3(...exit.position);
    const tangent = new ThreeVector3(...exit.tangent);
    let travel = 0;
    let expected = 0;
    let crossed = false;
    try {
      for (let tick = 1; tick <= 600; tick++) {
        applyStep(stepCourse(course, tick / 60), built.kinematicBodies);
        const before = new ThreeVector3().copy(body.translation());
        const speed = new ThreeVector3().copy(body.linvel()).length();
        built.world.step(built.eventQueue);
        const after = new ThreeVector3().copy(body.translation());
        if (
          travel === 0 &&
          (before.distanceTo(start) > SCALE.channelWidth / 2 ||
            before.clone().sub(start).dot(forward) < 0)
        )
          continue;
        expected += speed * built.world.timestep;
        travel += after.distanceTo(before);
        if (after.sub(end).dot(tangent) >= 0) {
          crossed = true;
          break;
        }
      }
      expect(crossed).toBe(true);
      expect(travel / expected).toBeGreaterThan(0.9);
    } finally {
      built.eventQueue.free();
      built.world.free();
    }
  });

  it("keeps every connector exit below the visible-kick threshold", () => {
    const course = assembleCourse(3452377378);
    const moduleBySlot = new Map(course.modules.map((module) => [module.slotIndex, module]));
    const samples = course.connectors
      .flatMap((connector) => {
        const nextSpec =
          connector.toSlotIndex === course.checkpoints.length - 1
            ? course.finish
            : moduleBySlot.get(connector.toSlotIndex)?.spec;
        return nextSpec
          ? [
              {
                seam: `connector->${connector.toSlotIndex}`,
                specs: [connector.spec, nextSpec] as const,
                anchor: connector.spec.footprint.exit,
              },
            ]
          : [];
      })
      .map(({ seam, specs, anchor }) => {
        const built = buildWorld(specs);
        built.world.timestep = 1 / 60;
        const tangent = new ThreeVector3(...anchor.tangent).normalize();
        const up = new ThreeVector3(...anchor.up).normalize();
        const start = new ThreeVector3(...anchor.position)
          .addScaledVector(tangent, -SCALE.marbleRadius * 3)
          .addScaledVector(up, SCALE.marbleRadius + FLOOR_THICKNESS / 2);
        const body = built.world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(start.x, start.y, start.z)
            .setLinvel(tangent.x * 1.5, tangent.y * 1.5, tangent.z * 1.5)
            .setCcdEnabled(true),
        );
        built.world.createCollider(
          RAPIER.ColliderDesc.ball(SCALE.marbleRadius)
            .setRestitution(SCALE.defaultRestitution)
            .setFriction(SCALE.defaultFriction),
          body,
        );

        let previousVelocity = body.linvel();
        let maximumUpwardImpulse = Number.NEGATIVE_INFINITY;
        let maximumDirectionChange = Number.NEGATIVE_INFINITY;
        for (let step = 0; step < 6; step += 1) {
          built.world.step();
          const position = body.translation();
          const velocity = body.linvel();
          const boundaryDistance =
            (position.x - anchor.position[0]) * tangent.x +
            (position.y - anchor.position[1]) * tangent.y +
            (position.z - anchor.position[2]) * tangent.z;
          if (Math.abs(boundaryDistance) <= SCALE.marbleRadius * 3) {
            maximumUpwardImpulse = Math.max(
              maximumUpwardImpulse,
              (velocity.x - previousVelocity.x) * up.x +
                (velocity.y - previousVelocity.y) * up.y +
                (velocity.z - previousVelocity.z) * up.z,
            );
            const previousDirection = new ThreeVector3(
              previousVelocity.x,
              previousVelocity.y,
              previousVelocity.z,
            ).normalize();
            maximumDirectionChange = Math.max(
              maximumDirectionChange,
              previousDirection.angleTo(
                new ThreeVector3(velocity.x, velocity.y, velocity.z).normalize(),
              ),
            );
          }
          previousVelocity = velocity;
        }
        built.world.free();
        return { seam, maximumUpwardImpulse, maximumDirectionChange };
      });

    expect(samples.length).toBeGreaterThan(0);
    const diagnostics = JSON.stringify(samples, null, 2);
    expect(
      Math.max(...samples.map(({ maximumUpwardImpulse }) => maximumUpwardImpulse)),
      diagnostics,
    ).toBeLessThan(0.05);
    expect(
      Math.max(...samples.map(({ maximumDirectionChange }) => maximumDirectionChange)),
      diagnostics,
    ).toBeLessThan(0.07);
  });

  it.each(["kinematics only", "live race"])(
    "does not launch a packed field upward at hairpin rail contacts (%s)",
    (mode) => {
      const seed = 3445150921;
      const course = assembleCourse(seed);
      const built = buildCourseWorld(course, assignStartPositions(seed, 15));
      let maximum:
        | {
            readonly elapsedSeconds: number;
            readonly marbleIndex: number;
            readonly colliderId: string;
            readonly yVelocity: number;
          }
        | undefined;

      for (let step = 1; step <= 35 * 60; step += 1) {
        const elapsedSeconds = step / 60;
        if (mode === "live race") built.stepMotion(elapsedSeconds);
        else applyStep(stepCourse(course, elapsedSeconds), built.kinematicBodies);
        built.world.step(built.eventQueue);
        built.eventQueue.drainContactForceEvents((event) => {
          const handles = [event.collider1(), event.collider2()];
          const marbleHandle = handles.find((handle) =>
            built.marbleIndicesByColliderHandle.has(handle),
          );
          const courseHandle = handles.find(
            (handle) => !built.marbleIndicesByColliderHandle.has(handle),
          );
          if (marbleHandle === undefined || courseHandle === undefined) return;
          const colliderId = built.colliderIdsByHandle.get(courseHandle);
          if (!colliderId?.startsWith("connector-")) return;
          const marbleIndex = built.marbleIndicesByColliderHandle.get(marbleHandle)!;
          const yVelocity = built.marbleBodies.get(marbleIndex)!.linvel().y;
          if (maximum === undefined || yVelocity > maximum.yVelocity) {
            maximum = { elapsedSeconds, marbleIndex, colliderId, yVelocity };
          }
        });
        built.eventQueue.drainCollisionEvents(() => {});
      }

      built.eventQueue.free();
      built.world.free();
      expect(maximum).toBeDefined();
      expect(maximum!.yVelocity, JSON.stringify(maximum, null, 2)).toBeLessThan(0.08);
    },
    30_000,
  );
});

it("keeps fast Whirlpool entries below the rails across blade phases", () => {
  const course = assembleCourse(133327318);
  const { entry, exit } = course.modules.find((m) => m.moduleId === "whirlpool")!.spec.footprint;
  const start = new ThreeVector3(...entry.position);
  const up = new ThreeVector3(...entry.up);
  const tangent = new ThreeVector3(...entry.tangent);
  const side = up.clone().cross(tangent);
  const length = new ThreeVector3(...exit.position).distanceTo(start);
  const built = buildCourseWorld(course, assignStartPositions(133327318, 1));
  const body = built.marbleBodies.get(0)!;
  try {
    for (const phase of [35.5167, 35.6, 35.7, 35.8, 35.9, 36, 36.1]) {
      const atStart = stepCourse(course, phase);
      for (const pose of atStart) {
        const part = built.kinematicBodies.get(pose.id)!;
        if (pose.position) part.setTranslation(new ThreeVector3(...pose.position), true);
        if (pose.rotation) {
          const [x, y, z, w] = pose.rotation;
          part.setRotation({ x, y, z, w }, true);
        }
      }
      body.setTranslation(
        start
          .clone()
          .addScaledVector(tangent, 0.115)
          .addScaledVector(up, SCALE.marbleRadius + FLOOR_THICKNESS / 2)
          .addScaledVector(side, -0.234),
        true,
      );
      body.setLinvel(tangent.clone().multiplyScalar(2.36), true);
      body.setAngvel(side.clone().multiplyScalar(2.36 / SCALE.marbleRadius), true);
      let along = 0;
      for (let tick = 1; tick <= 420 && along < length; tick++) {
        applyStep(stepCourse(course, phase + tick / 60), built.kinematicBodies);
        built.world.step(built.eventQueue);
        const delta = new ThreeVector3().copy(body.translation()).sub(start);
        along = delta.dot(tangent);
        expect(delta.dot(up)).toBeLessThan(0.32);
      }
      expect(along).toBeGreaterThanOrEqual(length);
    }
  } finally {
    built.eventQueue.free();
    built.world.free();
  }
});
